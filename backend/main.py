import os
import json
import base64
import sqlite3
import datetime
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import google.generativeai as genai
from dotenv import load_dotenv
from garminconnect import Garmin 

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

# --- DATABASE SETUP ---
def init_db():
    conn = sqlite3.connect('food_log.db')
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            original_text TEXT,
            items_json TEXT,
            total_calories INTEGER,
            date_added TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

init_db()

class FoodLog(BaseModel):
    text: str = ""
    image_data: str = ""

# --- GARMIN ENDPOINT (Total Calories Version) ---
@app.get("/garmin/sync")
def sync_garmin():
    token_dir = "garmin_tokens" 
    display_name = os.getenv("GARMIN_DISPLAY_NAME")
    
    if not display_name:
        raise HTTPException(status_code=400, detail="Check .env for GARMIN_DISPLAY_NAME")

    try:
        # 1. Initialize
        client = Garmin()
        
        # 2. Load Tokens
        try:
            client.garth.load(token_dir)
        except Exception:
            raise HTTPException(status_code=400, detail="Token missing. Run auth_garmin.py first!")

        # 3. FORCE the UUID
        client.display_name = display_name

        # 4. Get stats
        today = datetime.date.today()
        stats = client.get_stats(today.isoformat())
        
        # ⚠️ CHANGED: Now pulling 'totalKilocalories' (BMR + Active)
        total_cals = stats.get('totalKilocalories', 0) or 0
        
        return {"active_calories": total_cals}
        
    except Exception as e:
        print(f"Garmin Error: {e}")
        return {"active_calories": 0, "error": str(e)}
# ------------------------------------------

@app.get("/logs")
def get_logs():
    conn = sqlite3.connect('food_log.db')
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute("SELECT * FROM logs ORDER BY id DESC")
    rows = c.fetchall()
    conn.close()
    
    results = []
    for row in rows:
        results.append({
            "id": row["id"],
            "originalText": row["original_text"],
            "items": json.loads(row["items_json"]), 
            "total_calories": row["total_calories"]
        })
    return results

@app.delete("/logs/{log_id}")
def delete_log(log_id: int):
    conn = sqlite3.connect('food_log.db')
    c = conn.cursor()
    c.execute("DELETE FROM logs WHERE id=?", (log_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted"}

@app.post("/analyze")
async def analyze_food(log: FoodLog):
    try:
        model = genai.GenerativeModel('gemini-2.5-flash')
        
        prompt_text = """
        Analyze this food. Identify items, calories, protein.
        Return raw JSON only (no markdown):
        {
          "items": [{"name": "food", "calories": 0, "protein_g": 0}],
          "total_calories": 0
        }
        """
        
        content = [prompt_text]
        if log.text: content.append(f"User description: {log.text}")
        if log.image_data:
            content.append({"mime_type": "image/jpeg", "data": base64.b64decode(log.image_data)})

        response = model.generate_content(content)
        clean_text = response.text.replace('```json', '').replace('```', '')
        result_json = json.loads(clean_text)

        conn = sqlite3.connect('food_log.db')
        c = conn.cursor()
        c.execute("INSERT INTO logs (original_text, items_json, total_calories) VALUES (?, ?, ?)",
                  (log.text or "Image Analysis", json.dumps(result_json['items']), result_json['total_calories']))
        conn.commit()
        new_id = c.lastrowid
        conn.close()

        return {
            "id": new_id,
            "originalText": log.text or "Image Analysis",
            "items": result_json['items'],
            "total_calories": result_json['total_calories']
        }

    except Exception as e:
        print(f"Error: {e}") 
        raise HTTPException(status_code=500, detail=str(e))