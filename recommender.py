"""recommender.py — the machine-learning part of CineMatch.

Three recommendation methods:
1. Content-based: TF-IDF vectors built from genres and release decade.
2. Collaborative: item-item similarity plus biased ALS matrix factorisation.
3. Hybrid: a weighted blend of content and collaborative similarity.

The trained factors are cached in models/mf_model.npz and retrained if missing.
"""
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer

BASE = Path(__file__).resolve().parent
DATA = BASE / "data"
MODELS = BASE / "models"
K = 24
LAMBDA = 12.0
ITERS = 12
SEED = 42
RANK_BIAS = 0.35


def fit_biases(R, mu, reg_i=10.0, reg_u=15.0):
    """Damped mean-offset biases for items then users."""
    csr, csc = R.tocsr(), R.tocsc()
    n_i = np.diff(csc.indptr)
    b_i = np.asarray(csc.sum(axis=0)).ravel() - mu * n_i
    b_i = b_i / (n_i + reg_i)
    coo = R.tocoo()
    resid = coo.data - mu - b_i[coo.col]
    Ru = sparse.csr_matrix((resid, (coo.row, coo.col)), shape=R.shape)
    n_u = np.diff(csr.indptr)
    b_u = np.asarray(Ru.sum(axis=1)).ravel() / (n_u + reg_u)
    return b_u, b_i


def als(R, resid_matrix, k=K, lam=LAMBDA, iters=ITERS, seed=SEED):
    """Alternating least squares on a residual matrix."""
    rng = np.random.default_rng(seed)
    n_u, n_i = R.shape
    P = rng.normal(0, 0.1, (n_u, k))
    Q = rng.normal(0, 0.1, (n_i, k))
    csr, csc = resid_matrix.tocsr(), resid_matrix.tocsc()
    eye = lam * np.eye(k)
    for _ in range(iters):
        for u in range(n_u):
            s, e = csr.indptr[u], csr.indptr[u + 1]
            if s == e:
                continue
            idx, r = csr.indices[s:e], csr.data[s:e]
            V = Q[idx]
            P[u] = np.linalg.solve(V.T @ V + eye, V.T @ r)
        for i in range(n_i):
            s, e = csc.indptr[i], csc.indptr[i + 1]
            if s == e:
                continue
            idx, r = csc.indices[s:e], csc.data[s:e]
            U = P[idx]
            Q[i] = np.linalg.solve(U.T @ U + eye, U.T @ r)
    return P, Q


def train_mf(users, items, ratings, n_users, n_items, **kw):
    mu = float(np.mean(ratings))
    R = sparse.coo_matrix((ratings, (users, items)), shape=(n_users, n_items))
    b_u, b_i = fit_biases(R, mu)
    resid = ratings - mu - b_u[users] - b_i[items]
    P, Q = als(
        R,
        sparse.coo_matrix((resid, (users, items)), shape=(n_users, n_items)),
        **kw,
    )
    return dict(mu=mu, b_u=b_u, b_i=b_i, P=P, Q=Q)


def predict_mf(model, users, items):
    return np.clip(
        model["mu"] + model["b_u"][users] + model["b_i"][items]
        + np.sum(model["P"][users] * model["Q"][items], axis=1),
        1,
        5,
    )


def rmse(actual, predicted):
    return float(np.sqrt(np.mean((actual - predicted) ** 2)))


def mae(actual, predicted):
    return float(np.mean(np.abs(actual - predicted)))


class Recommender:
    """Recommendation engine used by the Flask application."""

    def __init__(self):
        self.movies = pd.read_csv(DATA / "movies.csv")
        self.ratings = pd.read_csv(DATA / "ratings.csv")
        self.movies["genre_list"] = self.movies["genres"].str.split("|")
        self.mid = self.movies["movieId"].to_numpy()
        self.m_index = {movie_id: i for i, movie_id in enumerate(self.mid)}
        self.user_ids = np.sort(self.ratings["userId"].unique())
        self.u_index = {user_id: i for i, user_id in enumerate(self.user_ids)}
        self._build_content()
        self.model, self.metrics = self._load_or_train()
        self.sim_cf = self._item_cf_similarity()
        self.sim_hybrid = 0.45 * self.sim_content + 0.55 * self.sim_cf
        self.U_hist = self.ratings.groupby("userId")

    def _build_content(self):
        decade = (self.movies["year"] // 10 * 10).astype(int).astype(str)
        docs = [
            " ".join(g.replace(" ", "_").replace("-", "_") for g in genres)
            + f" decade{d}"
            for genres, d in zip(self.movies["genre_list"], decade)
        ]
        tfidf = TfidfVectorizer(token_pattern=r"[^ ]+", lowercase=True, sublinear_tf=True)
        X = tfidf.fit_transform(docs)
        self.sim_content = (X @ X.T).toarray().astype(np.float32)
        self.tfidf_vocab = tfidf.get_feature_names_out()

    def _item_cf_similarity(self, shrink=30.0):
        """Item-item cosine similarity after removing each user's average rating."""
        users = self.ratings["userId"].map(self.u_index).to_numpy()
        items = self.ratings["movieId"].map(self.m_index).to_numpy()
        ratings = self.ratings["rating"].to_numpy(np.float32)
        n_users, n_items = len(self.user_ids), len(self.mid)
        mean_user = (
            np.bincount(users, weights=ratings, minlength=n_users)
            / np.maximum(np.bincount(users, minlength=n_users), 1)
        )
        centered = sparse.csr_matrix(
            (ratings - mean_user[users].astype(np.float32), (users, items)),
            shape=(n_users, n_items),
        )
        presence = sparse.csr_matrix(
            (np.ones_like(ratings), (users, items)),
            shape=(n_users, n_items),
        )
        numerator = (centered.T @ centered).toarray()
        co_rated = (presence.T @ presence).toarray()
        norms = np.sqrt(np.diag(numerator))
        norms[norms == 0] = 1
        similarity = numerator / np.outer(norms, norms) * (co_rated / (co_rated + shrink))
        np.fill_diagonal(similarity, 0)
        return np.clip(similarity, 0, 1).astype(np.float32)

    @staticmethod
    def _unit(matrix):
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        norms[norms == 0] = 1
        return matrix / norms

    def _load_or_train(self):
        model_file = MODELS / "mf_model.npz"
        metrics_file = MODELS / "metrics.json"
        try:
            saved = np.load(model_file)
            model = {key: saved[key] for key in ("b_u", "b_i", "P", "Q")}
            model["mu"] = float(saved["mu"])
            if (
                model["P"].shape[0] == len(self.user_ids)
                and model["Q"].shape[0] == len(self.mid)
            ):
                return model, json.loads(metrics_file.read_text())
        except Exception:
            pass
        print("[info] Training matrix-factorisation model (about 1–2 minutes, only once) ...")
        return self.train_and_save()

    def train_and_save(self):
        start = time.time()
        users = self.ratings["userId"].map(self.u_index).to_numpy()
        items = self.ratings["movieId"].map(self.m_index).to_numpy()
        ratings = self.ratings["rating"].to_numpy(float)
        n_users, n_items = len(self.user_ids), len(self.mid)

        rng = np.random.default_rng(SEED)
        mask = rng.random(len(ratings)) < 0.85
        evaluation_model = train_mf(
            users[mask], items[mask], ratings[mask], n_users, n_items
        )
        predicted = predict_mf(evaluation_model, users[~mask], items[~mask])
        actual = ratings[~mask]
        mean_rating = ratings[mask].mean()
        baseline_item = np.clip(
            mean_rating + evaluation_model["b_i"][items[~mask]], 1, 5
        )
        baseline_user_item = np.clip(
            mean_rating
            + evaluation_model["b_i"][items[~mask]]
            + evaluation_model["b_u"][users[~mask]],
            1,
            5,
        )
        metrics = {
            "k_factors": K,
            "regularisation": LAMBDA,
            "als_iterations": ITERS,
            "train_ratings": int(mask.sum()),
            "test_ratings": int((~mask).sum()),
            "rmse": {
                "Global average": round(rmse(np.full_like(actual, mean_rating), actual), 3),
                "Movie average (bias)": round(rmse(baseline_item, actual), 3),
                "Movie + user bias": round(rmse(baseline_user_item, actual), 3),
                "Matrix factorisation (ALS)": round(rmse(predicted, actual), 3),
            },
            "mae_mf": round(mae(predicted, actual), 3),
        }
        model = train_mf(users, items, ratings, n_users, n_items)
        MODELS.mkdir(exist_ok=True)
        np.savez_compressed(
            MODELS / "mf_model.npz",
            mu=model["mu"],
            b_u=model["b_u"],
            b_i=model["b_i"],
            P=model["P"],
            Q=model["Q"],
        )
        metrics_file = MODELS / "metrics.json"
        metrics_file.write_text(json.dumps(metrics, indent=2))
        print(f"[ok] trained in {time.time() - start:.0f}s  metrics={metrics['rmse']}")
        return model, metrics

    def card(self, index, **extra):
        movie = self.movies.iloc[index]
        result = {
            "movieId": int(movie.movieId),
            "title": movie.title,
            "year": int(movie.year),
            "genres": movie.genre_list,
            "n_ratings": int(movie.n_ratings),
            "avg_rating": float(movie.avg_rating),
        }
        result.update(extra)
        return result

    def search(self, query, limit=8):
        query = query.strip().lower()
        if not query:
            return []
        titles = self.movies["title"].str.lower()
        starts = self.movies[titles.str.startswith(query)]
        contains = self.movies[
            titles.str.contains(query, regex=False) & ~titles.str.startswith(query)
        ]
        hits = pd.concat(
            [
                starts.sort_values("n_ratings", ascending=False),
                contains.sort_values("n_ratings", ascending=False),
            ]
        ).head(limit)
        return [self.card(self.m_index[movie_id]) for movie_id in hits.movieId]

    def popular(self, genre=None, sort="popular", limit=18):
        movies = self.movies
        if genre and genre != "All":
            movies = movies[movies["genre_list"].map(lambda genres: genre in genres)]
        if sort == "top":
            movies = movies[movies.n_ratings >= 300].sort_values(
                ["avg_rating", "n_ratings"], ascending=False
            )
        elif sort == "new":
            movies = movies[movies.n_ratings >= 150].sort_values(
                ["year", "n_ratings"], ascending=False
            )
        else:
            movies = movies.sort_values("n_ratings", ascending=False)
        return [self.card(self.m_index[movie_id]) for movie_id in movies.movieId.head(limit)]

    def genres(self):
        return (
            self.movies["genre_list"]
            .explode()
            .value_counts()
            .loc[lambda values: values >= 20]
            .index.tolist()
        )

    def similar(self, movie_id, method="hybrid", n=12):
        index = self.m_index[int(movie_id)]
        similarity = {
            "content": self.sim_content,
            "collaborative": self.sim_cf,
            "hybrid": self.sim_hybrid,
        }[method][index].copy()
        similarity[index] = -1
        order = np.lexsort(
            (-self.movies["n_ratings"].to_numpy(), -np.round(similarity, 4))
        )[:n]
        source_genres = self.movies.iloc[index].genre_list
        output = []
        best = max(float(similarity[order[0]]), 1e-9)
        for j in order:
            shared = [
                genre
                for genre in self.movies.iloc[j].genre_list
                if genre in source_genres
            ]
            score = (
                float(similarity[j]) / best * 100
                if method == "collaborative"
                else float(similarity[j]) * 100
            )
            output.append(self.card(j, score=round(score, 1), shared=shared))
        return output

    def for_user(self, user_id, n=12):
        user_index = self.u_index[int(user_id)]
        history = self.U_hist.get_group(int(user_id))
        seen = history["movieId"].map(self.m_index).to_numpy()
        model = self.model
        predicted = np.clip(
            model["mu"] + model["b_u"][user_index] + model["b_i"]
            + model["Q"] @ model["P"][user_index],
            1,
            5,
        )
        rank = (
            model["mu"] + model["b_u"][user_index]
            + RANK_BIAS * model["b_i"] + model["Q"] @ model["P"][user_index]
        )
        rank[seen] = -9
        predicted[seen] = -1
        top = np.argsort(-rank)[:n]
        recommendations = [
            self.card(j, predicted=round(float(predicted[j]), 2)) for j in top
        ]
        best = history.sort_values("rating", ascending=False).head(8)
        liked = [
            self.card(self.m_index[row.movieId], rating=float(row.rating))
            for row in best.itertuples()
        ]
        genre_counts = {}
        for row in history.itertuples():
            for genre in self.movies.iloc[self.m_index[row.movieId]].genre_list:
                genre_counts[genre] = genre_counts.get(genre, 0) + 1
        top_genres = sorted(genre_counts.items(), key=lambda item: -item[1])[:6]
        return {
            "userId": int(user_id),
            "n_ratings": int(len(history)),
            "avg_rating": round(float(history.rating.mean()), 2),
            "genre_counts": top_genres,
            "liked": liked,
            "recommendations": recommendations,
        }

    def random_user(self):
        counts = self.ratings.groupby("userId").size()
        pool = counts[(counts >= 25) & (counts <= 120)].index.to_numpy()
        return int(np.random.choice(pool))

    def from_ratings(self, rated, n=12):
        """Fold a brand-new viewer's first movie ratings into a user profile."""
        model = self.model
        indices = np.array([self.m_index[int(movie_id)] for movie_id, _ in rated])
        values = np.array([float(stars) for _, stars in rated])
        residual = values - model["mu"] - model["b_i"][indices]
        user_bias = residual.sum() / (len(residual) + 15.0)
        vectors = model["Q"][indices]
        user_factors = np.linalg.solve(
            vectors.T @ vectors + 2.0 * np.eye(vectors.shape[1]),
            vectors.T @ (residual - user_bias),
        )
        predicted = np.clip(
            model["mu"] + user_bias + model["b_i"] + model["Q"] @ user_factors,
            1,
            5,
        )
        matrix_factor_score = (
            model["mu"] + user_bias + RANK_BIAS * model["b_i"]
            + model["Q"] @ user_factors
        )
        weights = values - values.mean() if np.ptp(values) > 0 else np.ones_like(values)
        affinity = (
            weights[:, None] * self.sim_hybrid[indices]
        ).sum(axis=0) / max(np.abs(weights).sum(), 1e-9)

        def standardise(vector):
            return (vector - vector.mean()) / (vector.std() + 1e-9)

        rank = 0.45 * standardise(matrix_factor_score) + 0.55 * standardise(affinity)
        rank[indices] = -99
        predicted[indices] = -1
        top = np.argsort(-rank)[:n]
        return [
            self.card(j, predicted=round(float(predicted[j]), 2)) for j in top
        ]

    def meta(self):
        return {
            "n_movies": int(len(self.movies)),
            "n_users": int(len(self.user_ids)),
            "n_ratings": int(len(self.ratings)),
            "genres": self.genres(),
            "metrics": self.metrics,
            "year_min": int(self.movies.year[self.movies.year > 0].min()),
            "year_max": int(self.movies.year.max()),
        }


if __name__ == "__main__":
    rec = Recommender()
    print(json.dumps(rec.metrics, indent=2))
