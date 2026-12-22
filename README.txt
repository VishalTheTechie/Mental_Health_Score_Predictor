MENTAL HEALTH SIGNAL - FIXED FILES

Files:
- Main.py: FastAPI backend
- script.js: frontend API request, validation, and result rendering
- index.html: frontend page
- style.css: frontend styling

Keep Mental_Health_Model.pkl in the same folder as Main.py.

Install dependencies in your activated virtual environment:
    pip install fastapi uvicorn pandas joblib scikit-learn

Start the backend from this folder:
    python -m uvicorn Main:app --reload --host 127.0.0.1 --port 8000

Check:
    http://127.0.0.1:8000/health
    http://127.0.0.1:8000/docs

Open index.html with VS Code Live Server. The frontend calls:
    http://127.0.0.1:8000/predict

This model output is an estimate for an educational project, not a clinical diagnosis.
