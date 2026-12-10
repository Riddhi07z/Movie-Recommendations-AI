# CineMatch — Movie Recommendation System

A Flask-based movie recommendation application with three ways to discover movies:

1. Find movies similar to a selected title.
2. Get recommendations for an existing viewer in the MovieTweetings dataset.
3. Build a new taste profile by rating at least three movies.

## Technology
- Python and Flask
- Pandas, NumPy and SciPy
- Scikit-learn (TF-IDF and cosine similarity)
- Biased matrix factorisation trained with Alternating Least Squares
- HTML, CSS and JavaScript

## Source code
Download **Movie-Recommender-Source.zip** from this repository and extract it. The archive contains the full application source, frontend, data preparation script, configuration and project explanation.

## Run locally
1. Install Python 3.9 or later.
2. Extract the ZIP and open the `Movie-Recommender` folder in a terminal.
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Prepare the MovieTweetings data:
   ```bash
   python prepare_data.py
   ```
5. Start the Flask app:
   ```bash
   python app.py
   ```
6. Open `http://127.0.0.1:5000`.

The first run may take longer because the public dataset is downloaded and processed and the recommendation model is trained/cached.

## Online deployment
This app uses Flask and a Python recommendation engine. GitHub Pages cannot run the backend. A Render deployment configuration is included in this repository; use the Render deploy link in the project landing page and follow the service creation steps. Render will provide the public application URL after the build succeeds.

## Source layout inside the ZIP
- `app.py` — Flask server and API routes.
- `recommender.py` — recommendation algorithms and model loading/training.
- `prepare_data.py` — downloads and processes MovieTweetings data.
- `static/` — interactive web interface.
- `PROJECT_EXPLAINED.md` — algorithm explanations, evaluation notes and viva questions.

## Data source
MovieTweetings: https://github.com/sidooms/MovieTweetings

Educational project. Not affiliated with IMDb or Twitter/X.
