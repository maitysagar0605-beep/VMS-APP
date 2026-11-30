import smtplib

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 587

try:
    print("Connecting to Gmail SMTP server...")
    server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT, timeout=10)

    print("Sending EHLO handshake...")
    server.ehlo()

    print("Initiating TLS Encryption...")
    tls_response = server.starttls()
    print(f"TLS Response: {tls_response}")

    print("✅ SUCCESS: Gmail SMTP connection and TLS encryption established!")
    server.quit()

except Exception as e:
    print(f"❌ ERROR: Failed to connect to Gmail SMTP server: {e}")