"""Flask backend for CineMatch (Movie Recommendation System).

Run: pip install -r requirements.txt && python prepare_data.py && python app.py
Open: http://127.0.0.1:5000
"""
import time
from flask import Flask, jsonify, request, send_from_directory
from recommender import Recommender

app = Flask(__name__, static_folder="static", static_url_path="")
REC = Recommender()
print(f"[ok] {len(REC.movies)} movies, {len(REC.user_ids)} users, {len(REC.ratings)} ratings loaded")


def err(msg, code=400):
    return jsonify({"error": msg}), code


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/meta")
def meta():
    return jsonify(REC.meta())


@app.get("/api/search")
def search():
    return jsonify(REC.search(request.args.get("q", "")))


@app.get("/api/popular")
def popular():
    sort = request.args.get("sort", "popular")
    if sort not in ("popular", "top", "new"):
        return err("sort must be popular, top or new")
    return jsonify(REC.popular(request.args.get("genre"), sort, int(request.args.get("limit", 18))))


@app.get("/api/similar")
def similar():
    t0 = time.perf_counter()
    method = request.args.get("method", "hybrid")
    if method not in ("content", "collaborative", "hybrid"):
        return err("method must be content, collaborative or hybrid")
    try:
        mid = int(request.args.get("movie_id", ""))
        if mid not in REC.m_index:
            raise KeyError
    except (ValueError, KeyError):
        return err("Unknown movie_id", 404)
    n = min(int(request.args.get("n", 12)), 30)
    src = REC.card(REC.m_index[mid])
    return jsonify({
        "movie": src,
        "method": method,
        "results": REC.similar(mid, method, n),
        "ms": round((time.perf_counter() - t0) * 1000, 1),
    })


@app.get("/api/user/<int:user_id>")
def user(user_id):
    t0 = time.perf_counter()
    if user_id not in REC.u_index:
        return err(f"Viewer #{user_id} not found. Valid ids are 1 to {len(REC.user_ids)}.", 404)
    out = REC.for_user(user_id, 12)
    out["ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return jsonify(out)


@app.get("/api/random-user")
def random_user():
    return jsonify({"userId": REC.random_user()})


@app.post("/api/taste")
def taste():
    t0 = time.perf_counter()
    data = request.get_json(silent=True) or {}
    rated = []
    for rating in data.get("ratings", []):
        try:
            mid, stars = int(rating["movie_id"]), float(rating["rating"])
        except (KeyError, TypeError, ValueError):
            return err("Each rating needs movie_id and rating")
        if mid not in REC.m_index or not 1 <= stars <= 5:
            return err("Invalid movie or rating (must be 1-5)")
        rated.append((mid, stars))
    if len(rated) < 3:
        return err("Please rate at least 3 movies.")
    return jsonify({
        "recommendations": REC.from_ratings(rated, 12),
        "n_rated": len(rated),
        "ms": round((time.perf_counter() - t0) * 1000, 1),
    })


if __name__ == "__main__":
    print("\n  Open http://127.0.0.1:5000 in your browser\n")
    app.run(host="127.0.0.1", port=5000, debug=False)
