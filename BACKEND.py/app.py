import hashlib
import re
import smtplib
import threading
from email.message import EmailMessage
from config import DB_CONFIG, EMAIL_CONFIG
from flask import Flask, jsonify, request
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error

app = Flask(__name__)
CORS(app)  # Enables Cross-Origin Resource Sharing for Expo React Native requests

# --- Email Configuration ---
SMTP_SERVER = EMAIL_CONFIG['smtp_server']
SMTP_PORT = EMAIL_CONFIG['smtp_port']
SENDER_EMAIL = EMAIL_CONFIG['sender_email']  # Replace with your Gmail address
SENDER_PASSWORD = EMAIL_CONFIG['sender_password']  # Replace with your 16-character Gmail App Password



def is_valid_email(email):
    """Simple regex validation for email/gmail format."""
    if not email:
        return False
    pattern = r"^[\w\.-]+@[\w\.-]+\.\w+$"
    return bool(re.match(pattern, email))


def send_checkin_email_async(to_email, visitor_name):
    """Sends check-in confirmation email in a background thread for fast API responses."""

    def send_mail():
        try:
            msg = EmailMessage()
            msg["Subject"] = "Check-In Confirmation"
            msg["From"] = SENDER_EMAIL
            msg["To"] = to_email
            msg.set_content(
                f"Hello {visitor_name},\n\n"
                "You have checked-in successfully ,Plese wait until your visit pass is verified\n\n"
                "Thank you!"
            )

            with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
                server.starttls()
                server.login(SENDER_EMAIL, SENDER_PASSWORD)
                server.send_message(msg)
            print(f"Check-in email sent successfully to {to_email}")
        except Exception as err:
            print(f"Failed to send email to {to_email}: {err}")

    threading.Thread(target=send_mail).start()


def get_db_connection():
    """Helper function to create a new MySQL connection."""
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        return connection
    except Error as err:
        print(f"Error connecting to MySQL: {err}")
        return None


# 1. Get List of Hosts
@app.route("/api/hosts", methods=["GET"])
def get_hosts():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT host_id, full_name, department FROM hosts")
        hosts = cursor.fetchall()
        return jsonify(hosts), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 2. Visitor Check-In (Fixed MySQL 8+ Error 1287 & Auto-Fetch Email)
@app.route("/api/checkin", methods=["POST"])
def checkin_visitor():
    data = request.get_json()
    if data is None:
        return jsonify({"error": "Request body is required."}), 400

    barcode = data.get("barcode", "").strip()
    name = data.get("name", "").strip()
    host_id = data.get("hostId")
    purpose = data.get("purpose", "").strip()
    provided_email = data.get("email", "").strip()

    if not barcode or not name or not host_id or not purpose:
        return jsonify({"error": "Barcode, name, host, and purpose are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        # Check if the visitor is already actively checked in
        check_active_query = """
            SELECT log_id FROM visit_logs
            WHERE barcode_id = %s AND status = 'CHECKED_IN'
        """
        cursor.execute(check_active_query, (barcode,))
        if cursor.fetchone():
            return jsonify({
                "error": (
                    "Visitor is already checked in. Please check out before"
                    " checking in again."
                )
            }), 400

        # Check existing visitor history to auto-fetch email if omitted
        cursor.execute(
            "SELECT email FROM visitors WHERE barcode_id = %s", (barcode,)
        )
        existing_visitor = cursor.fetchone()

        final_email = provided_email
        if not final_email and existing_visitor and existing_visitor["email"]:
            final_email = existing_visitor["email"]  # Auto-fetch from history

        # Upsert Visitor Profile using modern MySQL 8+ syntax (Fixes Error 1287)
        upsert_visitor_query = """
            INSERT INTO visitors (barcode_id, full_name, email)
            VALUES (%s, %s, %s) AS new_visitor
            ON DUPLICATE KEY UPDATE 
                full_name = new_visitor.full_name,
                email = IF(new_visitor.email IS NOT NULL AND new_visitor.email != '', new_visitor.email, visitors.email)
        """
        cursor.execute(
            upsert_visitor_query,
            (barcode, name, final_email if final_email else None),
        )

        # Insert Visit Log Entry (D3: VISIT_LOGS)
        insert_log_query = """
            INSERT INTO visit_logs (barcode_id, host_id, purpose, status)
            VALUES (%s, %s, %s, 'CHECKED_IN')
        """
        cursor.execute(insert_log_query, (barcode, host_id, purpose))
        log_id = cursor.lastrowid

        # Insert Arrival Alert Notification
        notif_msg = (
            f'SMS/EMAIL: Guest {name} has arrived for purpose: "{purpose}".'
        )
        insert_notif_query = """
            INSERT INTO notifications (host_id, type, message)
            VALUES (%s, 'ARRIVAL_ALERT', %s)
        """
        cursor.execute(insert_notif_query, (host_id, notif_msg))

        conn.commit()

        # Send confirmation email asynchronously if email is valid
        if final_email and is_valid_email(final_email):
            send_checkin_email_async(final_email, name)

        # Get formatted entry timestamp
        cursor.execute(
            "SELECT check_in_time FROM visit_logs WHERE log_id = %s", (log_id,)
        )
        log_entry = cursor.fetchone()
        check_in_time = (
            log_entry["check_in_time"].strftime("%I:%M:%S %p")
            if log_entry
            else "N/A"
        )

        return jsonify({
            "message": "Check-in successful",
            "logId": log_id,
            "checkInTime": check_in_time,
            "email": final_email,
        }), 201

    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 3. Visitor Check-Out
@app.route("/api/checkout", methods=["POST"])
def checkout_visitor():
    data = request.get_json()
    if data is None:
        return jsonify({"error": "Request body is required."}), 400

    barcode = data.get("barcode", "").strip()

    if not barcode:
        return jsonify({"error": "Barcode ID is required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        select_query = """
            SELECT log_id, host_id, barcode_id
            FROM visit_logs
            WHERE barcode_id = %s AND status = 'CHECKED_IN'
        """
        cursor.execute(select_query, (barcode,))
        record = cursor.fetchone()

        if not record:
            return jsonify({
                "error": "No active check-in record found for this Barcode ID."
            }), 404

        update_query = """
            UPDATE visit_logs
            SET check_out_time = NOW(), status = 'CHECKED_OUT'
            WHERE log_id = %s
        """
        cursor.execute(update_query, (record["log_id"],))

        notif_msg = (
            f"NOTIFICATION: Guest with Barcode [{barcode}] has checked out."
        )
        insert_notif_query = """
            INSERT INTO notifications (host_id, type, message)
            VALUES (%s, 'CHECKOUT_ALERT', %s)
        """
        cursor.execute(insert_notif_query, (record["host_id"], notif_msg))

        conn.commit()

        cursor.execute(
            "SELECT check_out_time FROM visit_logs WHERE log_id = %s",
            (record["log_id"],),
        )
        updated_entry = cursor.fetchone()
        check_out_time = (
            updated_entry["check_out_time"].strftime("%I:%M:%S %p")
            if updated_entry
            else "N/A"
        )

        return jsonify(
            {"message": "Check-out successful", "checkOutTime": check_out_time}
        ), 200

    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 4. Get Daily Logs (Admin Interface)
@app.route("/api/logs", methods=["GET"])
def get_daily_logs():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT
                vl.log_id,
                vl.barcode_id,
                v.full_name AS visitor_name,
                v.email AS visitor_email,
                h.full_name AS host_name,
                h.department,
                vl.purpose,
                DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time,
                IFNULL(DATE_FORMAT(vl.check_out_time, '%r'), '--') AS check_out_time,
                vl.status
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            ORDER BY vl.check_in_time DESC
        """
        cursor.execute(query)
        logs = cursor.fetchall()
        return jsonify(logs), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 5. Get Emergency Occupant List (Admin Interface)
@app.route("/api/emergency-list", methods=["GET"])
def get_emergency_list():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT
                vl.barcode_id,
                v.full_name AS visitor_name,
                v.email AS visitor_email,
                h.full_name AS host_name,
                DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            WHERE vl.status = 'CHECKED_IN'
        """
        cursor.execute(query)
        occupants = cursor.fetchall()
        return jsonify(occupants), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 6. Get Host Notifications (Host Interface)
@app.route("/api/notifications", methods=["GET"])
def get_notifications():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT
                n.notification_id,
                h.full_name AS host_name,
                n.type,
                n.message,
                DATE_FORMAT(n.created_at, '%r') AS created_at
            FROM notifications n
            JOIN hosts h ON n.host_id = h.host_id
            ORDER BY n.created_at DESC
        """
        cursor.execute(query)
        notifs = cursor.fetchall()
        return jsonify(notifs), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 7. Login & Authentication
@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json()
    if data is None:
        return jsonify({"error": "Request body is required."}), 400

    username = data.get("username", "").strip()
    password = data.get("password", "").strip()

    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        pwd_hash = hashlib.sha256(password.encode()).hexdigest()
        cursor.execute(
            "SELECT user_id, username, role, host_id FROM users WHERE"
            " username = %s AND password_hash = %s",
            (username, pwd_hash),
        )
        user = cursor.fetchone()

        if user:
            return jsonify({"message": "Login successful", "user": user}), 200
        return jsonify({"error": "Invalid username or password."}), 401
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 8. Host Visit Request Response (Updates log & inactivates pass on rejection)
@app.route("/api/visit-request/respond", methods=["POST"])
def respond_visit_request():
    data = request.get_json()
    if data is None:
        return jsonify({"error": "Request body is required."}), 400

    log_id = data.get("logId")
    action = data.get("action")

    if not log_id or action not in ["APPROVED", "REJECTED"]:
        return jsonify({
            "error": "Valid log ID and action (APPROVED/REJECTED) are required."
        }), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        new_status = "CHECKED_IN" if action == "APPROVED" else "REJECTED"
        cursor.execute(
            "UPDATE visit_logs SET status = %s WHERE log_id = %s",
            (new_status, log_id),
        )

        # Inactivate pass on rejection
        if action == "REJECTED":
            cursor.execute(
                "UPDATE visitor_passes SET status = 'EXPIRED' WHERE log_id ="
                " %s",
                (log_id,),
            )

        notif_msg = (
            f"STATUS UPDATE: Visit request #{log_id} has been {action.lower()}."
        )
        cursor.execute(
            "INSERT INTO notifications (host_id, type, message) SELECT host_id,"
            " 'ARRIVAL_ALERT', %s FROM visit_logs WHERE log_id = %s",
            (notif_msg, log_id),
        )

        conn.commit()
        return jsonify(
            {"message": f"Visit request {action.lower()} successfully."}
        ), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# 9. Visitor Pass Generation
@app.route("/api/pass/generate/<int:log_id>", methods=["GET"])
def generate_pass(log_id):
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT
                vl.log_id,
                v.full_name AS visitor_name,
                v.email AS visitor_email,
                vl.barcode_id,
                h.full_name AS host_name,
                h.department,
                vl.purpose,
                DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            WHERE vl.log_id = %s
        """
        cursor.execute(query, (log_id,))
        pass_data = cursor.fetchone()

        if not pass_data:
            return jsonify({"error": "Visit log record not found."}), 404

        pass_code = f"PASS-{log_id}-{pass_data['barcode_id']}"
        cursor.execute(
            "INSERT INTO visitor_passes (log_id, pass_code) VALUES (%s, %s) ON"
            " DUPLICATE KEY UPDATE status='ACTIVE'",
            (log_id, pass_code),
        )
        conn.commit()

        pass_data["pass_code"] = pass_code
        return jsonify(pass_data), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)