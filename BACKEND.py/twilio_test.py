from twilio.rest import Client

# Insert your ACTUAL credentials from the Twilio Console
TWILIO_ACCOUNT_SID = 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'  # Must start with AC
TWILIO_AUTH_TOKEN = 'your_32_character_auth_token_here'
TWILIO_PHONE_NUMBER = '+1xxxxxxxxxx'                       # Your Twilio virtual number

# Your real phone number with country code (e.g., '+919876543210')
TEST_RECIPIENT_NUMBER = '+91XXXXXXXXXX'

try:
    print("Connecting to Twilio API...")
    client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    
    message = client.messages.create(
        body="VMS Test: Twilio SMS service is working properly!",
        from_=TWILIO_PHONE_NUMBER,
        to=TEST_RECIPIENT_NUMBER
    )
    print(f"✅ SUCCESS: SMS sent! Message SID: {message.sid}")

except Exception as e:
    print(f"❌ ERROR: Failed to send SMS: {e}")