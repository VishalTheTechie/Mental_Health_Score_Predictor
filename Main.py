from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi.responses import FileResponse
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from fastapi.staticfiles import StaticFiles

# Load the model relative to this file, so the app works regardless of
# the terminal's current working directory.
BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "Mental_Health_Model.pkl"

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Model file not found: {MODEL_PATH}. "
        "Place Mental_Health_Model.pkl in the same folder as Main.py."
    )

model = joblib.load(MODEL_PATH)

app = FastAPI(
    title="Mental Health Signal API",
    description="Predicts a mental-health score from student lifestyle inputs.",
    version="1.0.0",
)

app.mount(
    "/static",
    StaticFiles(directory=BASE_DIR),
    name="static"
 )

# For local development. Restrict allow_origins to your frontend URL in production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StudentData(BaseModel):
    Age: int = Field(..., ge=10, le=100)
    Gender: Literal["Male", "Female"]
    Country: str = Field(..., min_length=1)
    Academic_Level: Literal["Undergraduate", "Graduate", "High School"]
    Most_Used_Platform: Literal[
        "Facebook", "LinkedIn", "Instagram", "Snapchat", "Twitter",
        "YouTube", "TikTok", "LINE", "KakaoTalk", "VKontakte",
        "WhatsApp", "WeChat",
    ]
    Purpose_Of_Use: Literal["Networking", "Education", "Entertainment", "News"]
    Avg_Daily_Usage_Hours: float = Field(..., ge=0, le=24)
    Daily_Unlocks: int = Field(..., ge=0)
    Study_Hours: float = Field(..., ge=0, le=24)
    Physical_Activity_Hours: float = Field(..., ge=0, le=24)
    Sleep_Hours_Per_Night: float = Field(..., ge=0, le=24)
    Stress_Level: Literal["Low", "Medium", "High", "Very High"]


class PredictionResponse(BaseModel):
    predicted_mental_health_score: float


TOP_COUNTRIES = {
    "India", "USA", "Canada", "Australia", "UK",
    "Germany", "Mexico", "Turkey", "France",
}


@app.get("/")
def home():
    return FileResponse(BASE_DIR / "index.html")

@app.post("/predict", response_model=PredictionResponse)
def predict(data: StudentData):
    country = data.Country.strip()
    grouped_country = country if country in TOP_COUNTRIES else "Other"

    # Keep these feature names aligned with the columns used during model training.
    input_row = pd.DataFrame([{
        "Age": data.Age,
        "Gender": data.Gender,
        "Country": country,
        "Academic_Level": data.Academic_Level,
        "Most_Used_Platform": data.Most_Used_Platform,
        "Purpose_Of_Use": data.Purpose_Of_Use,
        "Avg_Daily_Usage_Hours": data.Avg_Daily_Usage_Hours,
        "Daily_Unlocks": data.Daily_Unlocks,
        "Study_Hours": data.Study_Hours,
        "Physical_Activity_Hours": data.Physical_Activity_Hours,
        "Sleep_Hours_Per_Night": data.Sleep_Hours_Per_Night,
        "Stress_Level": data.Stress_Level,
        "Grouped_Country": grouped_country,
    }])

    prediction = float(model.predict(input_row)[0])

    # Keep the API response valid and within the score scale shown by the UI.
    if not pd.notna(prediction):
        raise ValueError("The model returned an invalid prediction.")

    prediction = max(0.0, min(10.0, prediction))
    return PredictionResponse(
        predicted_mental_health_score=round(prediction, 2)
    )
