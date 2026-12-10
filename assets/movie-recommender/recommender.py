# Reconstructed core workflow from the original May 2026 notebook PDF.
# Requires MovieLens Small CSV files in the working directory.

import pandas as pd
import numpy as np
import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

movies = pd.read_csv("movies.csv")
ratings = pd.read_csv("ratings.csv")
tags = pd.read_csv("tags.csv")
links = pd.read_csv("links.csv")

summary_stats = pd.DataFrame({
    "Metric": ["Number of Movies", "Number of Ratings", "Number of Tags",
               "Number of Users in Ratings", "Number of Users in Tags",
               "Unique Movies Rated", "Unique Movies Tagged"],
    "Value": [movies["movieId"].nunique(), ratings.shape[0], tags.shape[0],
              ratings["userId"].nunique(), tags["userId"].nunique(),
              ratings["movieId"].nunique(), tags["movieId"].nunique()]
})

import matplotlib.pyplot as plt
ratings["rating"].value_counts().sort_index().plot(kind="bar", figsize=(8,5))
plt.title("Distribution of Movie Ratings")
plt.xlabel("Rating")
plt.ylabel("Frequency")
plt.show()

movies_model = movies.copy()
tag_data = tags.groupby("movieId")["tag"].apply(
    lambda x: " ".join(x.astype(str))
).reset_index()
movies_model = movies_model.merge(tag_data, on="movieId", how="left")
movies_model["tag"] = movies_model["tag"].fillna("")

def clean_text(text):
    text = str(text).lower()
    text = re.sub(r"[|/\-]", " ", text)
    text = re.sub(r"[^a-zA-Z\s]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()

movies_model["genres_clean"] = movies_model["genres"].apply(clean_text)
movies_model["tag_clean"] = movies_model["tag"].apply(clean_text)
movies_model["clean_metadata"] = (
    movies_model["genres_clean"] + " " + movies_model["tag_clean"]
).str.strip()

tfidf = TfidfVectorizer(stop_words="english")
tfidf_matrix = tfidf.fit_transform(movies_model["clean_metadata"])
feature_names = tfidf.get_feature_names_out()
print(tfidf_matrix.shape)
print("actionanimation" in feature_names)

cosine_sim = cosine_similarity(tfidf_matrix)
print(cosine_sim.shape)

movies_model["title_clean"] = (
    movies_model["title"]
    .str.replace(r"\(\d{4}\)", "", regex=True)
    .str.strip()
    .str.lower()
)
indices = pd.Series(
    movies_model.index, index=movies_model["title_clean"]
).drop_duplicates()

def recommend_movies(title, num_recommendations=10):
    title = title.lower()
    if title not in indices:
        return f"Movie '{title}' not found in dataset."
    idx = indices[title]
    similarity_scores = list(enumerate(cosine_sim[idx]))
    similarity_scores = sorted(similarity_scores, key=lambda x: x[1], reverse=True)
    similarity_scores = similarity_scores[1:num_recommendations + 1]
    movie_indices = [i[0] for i in similarity_scores]
    recommendations = movies_model.iloc[movie_indices][["title", "genres"]].copy()
    recommendations["similarity_score"] = [round(i[1], 3) for i in similarity_scores]
    return recommendations.reset_index(drop=True)

recommend_movies("toy story")
recommend_movies("pulp fiction")
