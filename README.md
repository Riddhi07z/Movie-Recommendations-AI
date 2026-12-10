# CineMatch — Movie Recommendation System

A Flask web app with three recommendation modes built on the public MovieTweetings rating dataset.

1. **Similar to a movie** — content-based, collaborative or hybrid recommendations.
2. **For a viewer** — matrix-factorisation recommendations for an existing viewer in the dataset.
3. **Build my taste** — rate at least three movies and get recommendations for a new viewer (cold start).

## Technology
- Python and Flask
- Pandas, NumPy and SciPy
- Scikit-learn (TF-IDF and cosine similarity)
- Biased matrix factorisation trained with Alternating Least Squares (ALS)
- HTML, CSS and JavaScript with Chart.js

## Open the project
- **GitHub repository:** https://github.com/Riddhi07z/Movie-Recommendations-AI
- **GitHub Pages project page:** https://riddhi07z.github.io/Movie-Recommendations-AI/ (enable Pages from Settings → Pages, branch `main`, folder `/(root)`)
- **Interactive web app:** deploy the included Render Blueprint using the button below. Render supplies the live `onrender.com` URL after the build succeeds.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Riddhi07z/Movie-Recommendations-AI)

GitHub Pages serves static files only. The Flask backend and recommendation engine must run on a Python host such as Render.

## Run locally
Python 3.9 or later is recommended.

1. Clone this repository:
   ```bash
   git clone https://github.com/Riddhi07z/Movie-Recommendations-AI.git
   cd Movie-Recommendations-AI
   ```
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Prepare the MovieTweetings data (requires internet on first run):
   ```bash
   python prepare_data.py
   ```
4. Start the application:
   ```bash
   python app.py
   ```
5. Open `http://127.0.0.1:5000`.

If the trained ALS model is not present, the application trains and caches it on first startup. This may take a minute or two.

## Project files
- `app.py` — Flask server and JSON API.
- `recommender.py` — content-based, collaborative, hybrid and cold-start recommendation logic.
- `prepare_data.py` — downloads and processes MovieTweetings data into `data/`.
- `static/index.html` — interactive CineMatch interface.
- `static/style.css` and `static/script.js` — styling and frontend behaviour.
- `PROJECT_EXPLAINED.md` — algorithm explanations, evaluation notes and viva questions.
- `render.yaml` — Render web-service deployment blueprint.

## API
| Endpoint | Purpose |
|---|---|
| `GET /` | Interactive movie recommendation interface |
| `GET /api/meta` | Dataset sizes, genres and model evaluation metrics |
| `GET /api/search?q=inter` | Movie title autocomplete |
| `GET /api/popular?genre=Horror&sort=popular` | Browse popular movies |
| `GET /api/similar?movie_id=1&method=content` | Similar movies |
| `GET /api/user/<id>` | Recommendations for an existing viewer |
| `GET /api/random-user` | Choose a random viewer ID |
| `POST /api/taste` | Recommendations from at least three new ratings |

## Data and evaluation
The processing script filters the MovieTweetings data to movies with at least 100 ratings and viewers with at least 20 ratings among those movies. The project explanation documents the processed sample and held-out evaluation. RMSE is reported in rating-star units; lower is better.

Data source: [MovieTweetings](https://github.com/sidooms/MovieTweetings) (Dooms, De Pessemier & Martens, 2013). This educational project is not affiliated with IMDb or Twitter/X.
