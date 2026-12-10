# CineMatch — Project Explanation

## One-line summary
A web app that recommends movies using three machine-learning methods and reports how accurately its rating predictions perform.

## Dataset
- MovieTweetings contains real ratings posted on Twitter, linked to IMDb titles and genres.
- The processed sample contains 1,783 movies, 7,460 viewers and 456,894 ratings.
- Movies with fewer than 100 ratings and viewers with fewer than 20 ratings were filtered out.
- Ratings were converted from a 0–10 scale to a 1–5 star scale.
- The user–movie matrix is sparse: only about 3.4% of cells are filled.

## Recommendation methods

1. **Content-based filtering.** Each movie is represented by its genres and release decade. TF-IDF creates a vector and cosine similarity compares movies. It can work for new movies, but it relies mainly on genre information.
2. **Collaborative filtering.** Item-based similarity compares rating columns after subtracting each viewer's average rating. The project also uses biased matrix factorisation trained with Alternating Least Squares (ALS). The predicted rating is:
   `predicted rating = μ + b_user + b_movie + p_user · q_movie`
   The hidden factor vectors have 24 dimensions.
3. **Hybrid.** A weighted blend of content similarity and collaborative similarity:
   `0.45 × content similarity + 0.55 × collaborative similarity`.

## Cold start
A new viewer has no row in the rating matrix. The app asks them to rate at least three movies, then estimates a user factor with ridge regression and combines it with similarity to the movies they rated.

## Evaluation
The project explanation records the following held-out evaluation on 68,227 ratings (an 85/15 split):

| Model | RMSE (stars; lower is better) |
|---|---:|
| Global average | 0.844 |
| Movie average (bias) | 0.738 |
| Movie + viewer bias | 0.662 |
| Matrix factorisation (ALS) | 0.652 (MAE 0.484) |

The final model served by the app is retrained on all ratings after evaluation. The improvement over the baselines is modest; present that honestly.

## Viva questions

**What is the difference between content-based and collaborative filtering?** Content-based filtering uses item attributes such as genres. Collaborative filtering uses patterns in user ratings.

**What is cold start?** New users or items have no ratings, so collaborative filtering has little or no data to learn from. This project handles a new user by folding their first ratings into a new user profile.

**What is TF-IDF?** Term frequency–inverse document frequency. Rare tags can receive more weight than common tags.

**What is cosine similarity?** The cosine of the angle between two vectors. A value near 1 indicates similar directions.

**What is matrix factorisation?** The large viewer-by-movie matrix is represented by two smaller factor matrices. Their dot product estimates missing ratings.

**Why RMSE?** It measures rating prediction error in star units and penalises larger errors more heavily than MAE.

**Why is the gain over baselines small?** The dataset is sparse and noisy, with relatively few ratings per viewer and strong popularity effects.

**How could it be improved?** Use more data, tune model hyperparameters with cross-validation, include cast/plot metadata, improve diversity re-ranking, and evaluate ranking quality with precision@k or NDCG.

**What are the limitations?** Popularity bias, no real poster imagery, a Twitter-user rating population, and a filtered catalogue of 1,783 movies.

## Demo sequence
1. Search for “Interstellar” and compare Content, Collaborative and Hybrid results.
2. Open “For a viewer” and use the random viewer option.
3. Open “Build my taste”, rate four or five movies, and request recommendations.
