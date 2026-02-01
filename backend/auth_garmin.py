import os
from garminconnect import Garmin

# ⚠️ ENTER YOUR REAL DETAILS HERE
email = "dbaverill@gmail.com"
password = "Gussie@11!!!!"
token_dir = "garmin_tokens"

def get_mfa_code():
    """Force the script to ask for the code"""
    code = input("⚠️ ENTER THE CODE FROM YOUR TEXT MESSAGE HERE: ")
    return code

try:
    print(f"1. Attempting to log in as {email}...")
    
    # We pass 'prompt_mfa=get_mfa_code' to force it to ask us
    client = Garmin(email, password, prompt_mfa=get_mfa_code)
    client.login()
    
    print("2. Login successful! Saving the Golden Ticket...")
    client.garth.dump(token_dir)
    
    print("✅ SUCCESS! You can now restart the backend and use the app.")

except Exception as e:
    print(f"❌ CRASHED: {e}")