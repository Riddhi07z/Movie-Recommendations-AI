"""Build data/movies.csv and data/ratings.csv from the public MovieTweetings dataset.

The script keeps movies with at least 100 ratings and viewers with at least 20
ratings among those movies. Ratings are converted to a 1–5 star scale.
"""
import html
import io
import urllib.request
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent
RAW = "https://raw.githubusercontent.com/sidooms/MovieTweetings/master/latest/"


def fetch(name):
    with urllib.request.urlopen(RAW + name, timeout=120) as response:
        return io.StringIO(response.read().decode("utf-8", "replace"))


def main():
    print("Downloading MovieTweetings ...")
    ratings = pd.read_csv(
        fetch("ratings.dat"),
        sep="::",
        engine="python",
        names=["userId", "imdb", "rating", "ts"],
    )
    movies = pd.read_csv(
        fetch("movies.dat"),
        sep="::",
        engine="python",
        names=["imdb", "title", "genres"],
        dtype={"imdb": str},
    )
    ratings["imdb"] = ratings["imdb"].astype(str).str.zfill(7)
    movies["imdb"] = movies["imdb"].astype(str).str.zfill(7)

    counts = ratings.groupby("imdb").size()
    keep = counts[counts >= 100].index
    ratings = ratings[ratings["imdb"].isin(keep)]
    user_counts = ratings.groupby("userId").size()
    ratings = ratings[ratings["userId"].isin(user_counts[user_counts >= 20].index)].copy()

    movies = movies[movies["imdb"].isin(ratings["imdb"].unique())].copy()
    movies["title"] = movies["title"].map(
        lambda value: html.unescape(html.unescape(str(value)).replace("&x27;", "'"))
    )
    movies["year"] = (
        movies["title"].str.extract(r"\((\d{4})\)\s*$")[0].astype(float).fillna(0).astype(int)
    )
    movies["title"] = movies["title"].str.replace(r"\s*\(\d{4}\)\s*$", "", regex=True)
    movies["genres"] = movies["genres"].fillna("").replace("", "Unknown")
    movies = movies.reset_index(drop=True)
    movies.insert(0, "movieId", movies.index + 1)
    id_map = dict(zip(movies["imdb"], movies["movieId"]))

    ratings["movieId"] = ratings["imdb"].map(id_map)
    ratings["rating"] = (ratings["rating"] / 2).round(1).clip(lower=1)
    ratings["rating"] = (ratings["rating"] * 2).round() / 2
    user_map = {user_id: i + 1 for i, user_id in enumerate(sorted(ratings["userId"].unique()))}
    ratings["userId"] = ratings["userId"].map(user_map)

    stats = ratings.groupby("movieId")["rating"].agg(n_ratings="count", avg_rating="mean").round(2)
    movies = movies.merge(stats, on="movieId")
    (BASE / "data").mkdir(exist_ok=True)
    movies[["movieId", "imdb", "title", "year", "genres", "n_ratings", "avg_rating"]].to_csv(
        BASE / "data/movies.csv", index=False
    )
    ratings[["userId", "movieId", "rating"]].to_csv(BASE / "data/ratings.csv", index=False)
    print(f"movies={len(movies)} users={ratings.userId.nunique()} ratings={len(ratings)}")


if __name__ == "__main__":
    main()
