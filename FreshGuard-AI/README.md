# FreshGuard AI

FreshGuard AI is a two-part tomato inspection prototype. The Next.js frontend accepts an image and presents an inspection result; the FastAPI backend exposes authenticated inspection endpoints and uses MongoDB for inspection records. It uses the repository's YOLO tomato-ripeness classifier and tomato detector; it does not provide cardboard inspection.

## Run locally

```bash
cd frontend
npm install
npm run dev
```

In a second terminal:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open `http://localhost:3000`. Backend model paths and MongoDB settings are documented in [the backend README](./backend/README.md). Single-image checks classify tomato ripeness; batch checks detect tomatoes and require manual review.
