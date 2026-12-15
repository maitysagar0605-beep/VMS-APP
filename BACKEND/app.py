import csv
import hashlib
import io
import os
import re
import smtplib
import threading
from datetime import datetime
from email.message import EmailMessage

from config import DB_CONFIG, EMAIL_CONFIG
from flask import Flask, Response, jsonify, request
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error

app = Flask(__name__)
CORS(app)

# --- Email Configuration ---
SMTP_SERVER = EMAIL_CONFIG["smtp_server"]
SMTP_PORT = EMAIL_CONFIG["smtp_port"]
SMTP_LOGIN = EMAIL_CONFIG.get("smtp_login", EMAIL_CONFIG["sender_email"])
SENDER_EMAIL = EMAIL_CONFIG["sender_email"]
SENDER_PASSWORD = EMAIL_CONFIG["sender_password"]


@app.route("/", methods=["GET"])
def health_check():
    """Health check endpoint for Render deployment verification."""
    conn = get_db_connection()
    if not conn:
        return jsonify({"status": "error", "database": "disconnected"}), 500
    conn.close()
    return jsonify({"status": "ok", "database": "connected"}), 200


def is_valid_email(email):
    """Simple regex validation for email/gmail format."""
    if not email:
        return False
    pattern = r"^[\w\.-]+@[\w\.-]+\.\w+$"
    return bool(re.match(pattern, email))


def send_email_async(to_email, subject, body_text):
    """Sends notification emails in a background thread."""

    def send_mail():
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = SENDER_EMAIL
            msg["To"] = to_email
            msg.set_content(body_text)

            with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
                server.starttls()
                server.login(SMTP_LOGIN, SENDER_PASSWORD)
                server.send_message(msg)
            print(f"Email sent successfully to {to_email}")
        except Exception as err:
            print(f"Failed to send email to {to_email}: {err}")

    threading.Thread(target=send_mail, daemon=True).start()


def get_db_connection():
    """Creates a new MySQL connection."""
    try:
        return mysql.connector.connect(**DB_CONFIG)
    except Error as err:
        print(f"Error connecting to MySQL: {err}")
        return None


# ==========================================
# 1. AUTHENTICATION & USERS (ADMIN CRUD)
# ==========================================
@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json() or {}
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
        query = """
            SELECT u.user_id, u.username, u.role, u.host_id, h.full_name AS host_name, h.department
            FROM users u
            LEFT JOIN hosts h ON u.host_id = h.host_id
            WHERE u.username = %s AND u.password_hash = %s
        """
        cursor.execute(query, (username, pwd_hash))
        user = cursor.fetchone()

        if user:
            return jsonify({"message": "Login successful", "user": user}), 200
        return jsonify({"error": "Invalid username or password."}), 401
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/users", methods=["GET"])
def get_users():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT u.user_id, u.username, u.role, u.host_id, h.full_name AS host_name,
                   DATE_FORMAT(u.created_at, '%Y-%m-%d %r') AS created_at
            FROM users u
            LEFT JOIN hosts h ON u.host_id = h.host_id
            ORDER BY u.user_id DESC
        """
        cursor.execute(query)
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/users", methods=["POST"])
def create_user():
    data = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "").strip()
    role = data.get("role", "SECURITY").strip().upper()
    host_id = data.get("hostId")

    if not username or not password or role not in ["ADMIN", "SECURITY", "HOST"]:
        return jsonify({"error": "Valid username, password, and role are required."}), 400

    if role == "HOST" and not host_id:
        return jsonify({"error": "Please select a Host profile for HOST role."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        pwd_hash = hashlib.sha256(password.encode()).hexdigest()
        assigned_host = host_id if role == "HOST" else None
        cursor.execute(
            "INSERT INTO users (username, password_hash, role, host_id) VALUES (%s, %s, %s, %s)",
            (username, pwd_hash, role, assigned_host),
        )
        conn.commit()
        return jsonify({"message": f"User '{username}' created successfully."}), 201
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/users/<int:user_id>", methods=["DELETE"])
def delete_user(user_id):
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
        conn.commit()
        return jsonify({"message": "User deleted successfully."}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 2. HOSTS MANAGEMENT (READ & ADMIN CRUD)
# ==========================================
@app.route("/api/hosts", methods=["GET"])
def get_hosts():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT host_id, full_name, department, email, phone FROM hosts ORDER BY full_name ASC")
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/hosts", methods=["POST"])
def add_host():
    data = request.get_json() or {}
    full_name = data.get("fullName", "").strip()
    department = data.get("department", "").strip()
    email = data.get("email", "").strip()
    phone = data.get("phone", "").strip()

    if not full_name or not department or not email:
        return jsonify({"error": "Full name, department, and email are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO hosts (full_name, department, email, phone) VALUES (%s, %s, %s, %s)",
            (full_name, department, email, phone if phone else None),
        )
        conn.commit()
        return jsonify({"message": "Host added successfully."}), 201
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/hosts/<int:host_id>", methods=["PUT"])
def update_host(host_id):
    """Updates existing host profile details from Admin Console."""
    data = request.get_json() or {}
    full_name = data.get("fullName", "").strip()
    department = data.get("department", "").strip()
    email = data.get("email", "").strip()
    phone = data.get("phone", "").strip()

    if not full_name or not department or not email:
        return jsonify({"error": "Full name, department, and email are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            UPDATE hosts
            SET full_name = %s,
                department = %s,
                email = %s,
                phone = %s
            WHERE host_id = %s
            """,
            (full_name, department, email, phone if phone else None, host_id),
        )
        conn.commit()
        return jsonify({"message": "Host updated successfully."}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/hosts/<int:host_id>", methods=["DELETE"])
def delete_host(host_id):
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM hosts WHERE host_id = %s", (host_id,))
        conn.commit()
        return jsonify({"message": "Host deleted successfully."}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 3. VISITORS LOOKUP & ADMIN CRUD (PATCHED)
# ==========================================
@app.route("/api/visitors", methods=["GET"])
def get_all_visitors():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT visitor_id, barcode_id, full_name, phone, email,
                   DATE_FORMAT(created_at, '%Y-%m-%d %r') AS created_at
            FROM visitors
            ORDER BY visitor_id DESC
            """
        )
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/visitors/<barcode_id>", methods=["GET"])
def lookup_visitor(barcode_id):
    """Auto-fills returning visitor details after scanning barcode."""
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT barcode_id, full_name, phone, email FROM visitors WHERE barcode_id = %s",
            (barcode_id.strip(),),
        )
        visitor = cursor.fetchone()
        if visitor:
            return jsonify(visitor), 200
        return jsonify({"message": "New visitor"}), 404
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/visitors/<int:visitor_id>", methods=["PUT"])
def update_visitor(visitor_id):
    """Updates visitor details from Admin Console."""
    data = request.get_json() or {}
    full_name = data.get("fullName", "").strip()
    email = data.get("email", "").strip()
    phone = data.get("phone", "").strip()

    if not full_name:
        return jsonify({"error": "Visitor full name is required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            UPDATE visitors
            SET full_name = %s,
                email = %s,
                phone = %s
            WHERE visitor_id = %s
            """,
            (full_name, email if email else None, phone if phone else None, visitor_id),
        )
        conn.commit()
        return jsonify({"message": "Visitor profile updated successfully."}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/visitors/<int:visitor_id>", methods=["DELETE"])
def delete_visitor(visitor_id):
    """Deletes a visitor profile (if no foreign key logs block it)."""
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM visitors WHERE visitor_id = %s", (visitor_id,))
        conn.commit()
        return jsonify({"message": "Visitor deleted successfully."}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": "Cannot delete visitor with existing visit logs."}), 400
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 4. VISITOR CHECK-IN, STATUS & CHECK-OUT
# ==========================================
@app.route("/api/checkin", methods=["POST"])
def checkin_visitor():
    data = request.get_json() or {}
    barcode = data.get("barcode", "").strip()
    name = data.get("name", "").strip()
    host_id = data.get("hostId")
    purpose = data.get("purpose", "").strip()
    provided_email = data.get("email", "").strip()
    provided_phone = data.get("phone", "").strip()

    if not barcode or not name or not host_id or not purpose:
        return jsonify({"error": "Barcode, name, host, and purpose are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT log_id, status FROM visit_logs
            WHERE barcode_id = %s AND status IN ('PENDING', 'CHECKED_IN')
            """,
            (barcode,),
        )
        active = cursor.fetchone()
        if active:
            return jsonify({
                "error": f"Visitor already has an active record ({active['status']}). Please check out first."
            }), 400

        cursor.execute("SELECT email, phone FROM visitors WHERE barcode_id = %s", (barcode,))
        existing_visitor = cursor.fetchone()
        final_email = provided_email or (existing_visitor["email"] if existing_visitor else "")
        final_phone = provided_phone or (existing_visitor["phone"] if existing_visitor else "")

        if final_email:
            cursor.execute(
                "SELECT barcode_id FROM visitors WHERE email = %s AND barcode_id != %s",
                (final_email, barcode),
            )
            if cursor.fetchone():
                return jsonify({
                    "error": "Sorry, but this email is already in our records."
                }), 400

        if existing_visitor:
            cursor.execute(
                """
                UPDATE visitors
                SET full_name = %s,
                    phone = %s,
                    email = %s
                WHERE barcode_id = %s
                """,
                (
                    name,
                    final_phone if final_phone else None,
                    final_email if final_email else None,
                    barcode,
                ),
            )
        else:
            cursor.execute(
                """
                INSERT INTO visitors (barcode_id, full_name, phone, email)
                VALUES (%s, %s, %s, %s)
                """,
                (
                    barcode,
                    name,
                    final_phone if final_phone else None,
                    final_email if final_email else None,
                ),
            )

        cursor.execute(
            """
            INSERT INTO visit_logs (barcode_id, host_id, purpose, status)
            VALUES (%s, %s, %s, 'PENDING')
            """,
            (barcode, host_id, purpose),
        )
        log_id = cursor.lastrowid

        notif_msg = f'ARRIVAL REQUEST: Guest {name} ({barcode}) is waiting for approval. Purpose: "{purpose}".'
        cursor.execute(
            "INSERT INTO notifications (host_id, type, message) VALUES (%s, 'ARRIVAL_ALERT', %s)",
            (host_id, notif_msg),
        )

        conn.commit()

        # 1. Fetch Host details to send arrival notification email
        cursor.execute("SELECT full_name, email FROM hosts WHERE host_id = %s", (host_id,))
        host_info = cursor.fetchone()

        if host_info and host_info.get("email") and is_valid_email(host_info["email"]):
            send_email_async(
                host_info["email"],
                f"New Visitor Arrival Request: {name} ({barcode})",
                f"Hello {host_info['full_name']},\n\n"
                f"A visitor has arrived at the desk and requested to meet with you:\n"
                f"- Visitor Name: {name}\n"
                f"- Visitor ID / Barcode: {barcode}\n"
                f"- Phone: {final_phone or 'N/A'}\n"
                f"- Email: {final_email or 'N/A'}\n"
                f"- Purpose of Visit: {purpose}\n\n"
                f"Please log in to the Visitor Management App to APPROVE or REJECT this visit request.",
            )

        # 2. Send confirmation email to Visitor
        if final_email and is_valid_email(final_email):
            send_email_async(
                final_email,
                "Check-In Request Received",
                f"Hello {name},\n\nYour visit request has been logged. Please wait while your host approves your visit pass.\n\nThank you!",
            )

        cursor.execute("SELECT check_in_time FROM visit_logs WHERE log_id = %s", (log_id,))
        log_entry = cursor.fetchone()
        check_in_time = log_entry["check_in_time"].strftime("%I:%M:%S %p") if log_entry else "N/A"

        return jsonify({
            "message": "Check-in request submitted (Awaiting Approval)",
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


@app.route("/api/visitor/status/<barcode_id>", methods=["GET"])
def check_visitor_status(barcode_id):
    """Lets walk-in visitors check approval status & get pass once approved."""
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT vl.log_id, vl.barcode_id, vl.status AS visit_status, vl.purpose,
                   DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time,
                   v.full_name AS visitor_name, v.email AS visitor_email,
                   h.full_name AS host_name, h.department,
                   vp.pass_code, vp.status AS pass_status
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            LEFT JOIN visitor_passes vp ON vl.log_id = vp.log_id
            WHERE vl.barcode_id = %s
            ORDER BY vl.log_id DESC
            LIMIT 1
        """
        cursor.execute(query, (barcode_id.strip(),))
        record = cursor.fetchone()
        if not record:
            return jsonify({"error": "No visit record found for this Barcode ID."}), 404
        return jsonify(record), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/checkout", methods=["POST"])
def checkout_visitor():
    data = request.get_json() or {}
    barcode = data.get("barcode", "").strip()

    if not barcode:
        return jsonify({"error": "Barcode ID is required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT log_id, host_id, barcode_id
            FROM visit_logs
            WHERE barcode_id = %s AND status IN ('CHECKED_IN', 'PENDING')
            """,
            (barcode,),
        )
        record = cursor.fetchone()

        if not record:
            return jsonify({"error": "No active check-in record found for this Barcode ID."}), 404

        cursor.execute(
            "UPDATE visit_logs SET check_out_time = NOW(), status = 'CHECKED_OUT' WHERE log_id = %s",
            (record["log_id"],),
        )

        cursor.execute(
            "UPDATE visitor_passes SET status = 'EXPIRED' WHERE log_id = %s",
            (record["log_id"],),
        )

        notif_msg = f"CHECKOUT: Guest with Barcode [{barcode}] has checked out."
        cursor.execute(
            "INSERT INTO notifications (host_id, type, message) VALUES (%s, 'CHECKOUT_ALERT', %s)",
            (record["host_id"], notif_msg),
        )

        conn.commit()

        cursor.execute("SELECT check_out_time FROM visit_logs WHERE log_id = %s", (record["log_id"],))
        updated_entry = cursor.fetchone()
        check_out_time = updated_entry["check_out_time"].strftime("%I:%M:%S %p") if updated_entry else "N/A"

        return jsonify({"message": "Check-out successful & pass expired", "checkOutTime": check_out_time}), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 5. HOST APPROVAL WORKFLOW & NOTIFICATIONS
# ==========================================
@app.route("/api/host/dashboard", methods=["GET"])
def get_host_dashboard():
    host_id = request.args.get("hostId")
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        if host_id:
            req_query = """
                SELECT vl.log_id, vl.barcode_id, v.full_name AS visitor_name, v.phone AS visitor_phone,
                       v.email AS visitor_email, h.full_name AS host_name, h.department, vl.purpose,
                       DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time, vl.status
                FROM visit_logs vl
                JOIN visitors v ON vl.barcode_id = v.barcode_id
                JOIN hosts h ON vl.host_id = h.host_id
                WHERE vl.host_id = %s
                ORDER BY vl.check_in_time DESC
            """
            cursor.execute(req_query, (host_id,))
            requests_list = cursor.fetchall()

            notif_query = """
                SELECT n.notification_id, h.full_name AS host_name, n.type, n.message,
                       DATE_FORMAT(n.created_at, '%r') AS created_at
                FROM notifications n
                JOIN hosts h ON n.host_id = h.host_id
                WHERE n.host_id = %s
                ORDER BY n.created_at DESC
            """
            cursor.execute(notif_query, (host_id,))
            notifs_list = cursor.fetchall()
        else:
            cursor.execute(
                """
                SELECT vl.log_id, vl.barcode_id, v.full_name AS visitor_name, v.phone AS visitor_phone,
                       v.email AS visitor_email, h.full_name AS host_name, h.department, vl.purpose,
                       DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time, vl.status
                FROM visit_logs vl
                JOIN visitors v ON vl.barcode_id = v.barcode_id
                JOIN hosts h ON vl.host_id = h.host_id
                ORDER BY vl.check_in_time DESC
                """
            )
            requests_list = cursor.fetchall()

            cursor.execute(
                """
                SELECT n.notification_id, h.full_name AS host_name, n.type, n.message,
                       DATE_FORMAT(n.created_at, '%r') AS created_at
                FROM notifications n
                JOIN hosts h ON n.host_id = h.host_id
                ORDER BY n.created_at DESC
                """
            )
            notifs_list = cursor.fetchall()

        return jsonify({"requests": requests_list, "notifications": notifs_list}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/visit-request/respond", methods=["POST"])
def respond_visit_request():
    data = request.get_json() or {}
    log_id = data.get("logId")
    action = data.get("action")

    if not log_id or action not in ["APPROVED", "REJECTED"]:
        return jsonify({"error": "Valid log ID and action (APPROVED/REJECTED) are required."}), 400

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        new_status = "CHECKED_IN" if action == "APPROVED" else "REJECTED"
        cursor.execute("UPDATE visit_logs SET status = %s WHERE log_id = %s", (new_status, log_id))

        cursor.execute(
            """
            SELECT vl.log_id, vl.barcode_id, vl.host_id, v.full_name, v.email
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            WHERE vl.log_id = %s
            """,
            (log_id,),
        )
        info = cursor.fetchone()

        pass_code = None
        if action == "APPROVED" and info:
            pass_code = f"PASS-{log_id}-{info['barcode_id']}"
            cursor.execute("SELECT pass_id FROM visitor_passes WHERE log_id = %s", (log_id,))
            existing_pass = cursor.fetchone()

            if existing_pass:
                cursor.execute(
                    "UPDATE visitor_passes SET pass_code = %s, status = 'ACTIVE' WHERE log_id = %s",
                    (pass_code, log_id),
                )
            else:
                cursor.execute(
                    "INSERT INTO visitor_passes (log_id, pass_code, status) VALUES (%s, %s, 'ACTIVE')",
                    (log_id, pass_code),
                )
            if info["email"] and is_valid_email(info["email"]):
                send_email_async(
                    info["email"],
                    "Visit Approved - Official Visitor Pass",
                    f"Hello {info['full_name']},\n\nYour visit has been APPROVED.\nYour Pass Code is: {pass_code}\n\nPlease present this pass code at the security desk.",
                )
        elif action == "REJECTED":
            cursor.execute("UPDATE visitor_passes SET status = 'REVOKED' WHERE log_id = %s", (log_id,))
            if info and info["email"] and is_valid_email(info["email"]):
                send_email_async(
                    info["email"],
                    "Visit Request Update",
                    f"Hello {info['full_name']},\n\nWe regret to inform you that your visit request (#{log_id}) was declined by the host.",
                )

        notif_msg = f"STATUS UPDATE: Visit request #{log_id} has been {action.lower()}."
        cursor.execute(
            """
            INSERT INTO notifications (host_id, type, message)
            SELECT host_id, 'STATUS_UPDATE', %s FROM visit_logs WHERE log_id = %s
            """,
            (notif_msg, log_id),
        )

        conn.commit()
        return jsonify({
            "message": f"Visit request {action.lower()} successfully.",
            "passCode": pass_code,
        }), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 6. VISITOR PASS GENERATION & VERIFICATION
# ==========================================
@app.route("/api/pass/generate/<int:log_id>", methods=["GET"])
def generate_pass(log_id):
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT vl.log_id, v.full_name AS visitor_name, v.email AS visitor_email,
                   vl.barcode_id, h.full_name AS host_name, h.department, vl.purpose,
                   vl.status AS visit_status,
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

        if pass_data["visit_status"] != "CHECKED_IN":
            return jsonify({"error": f"Pass unavailable while visit status is {pass_data['visit_status']}."}), 400

        pass_code = f"PASS-{log_id}-{pass_data['barcode_id']}"
        cursor.execute("SELECT pass_id FROM visitor_passes WHERE log_id = %s", (log_id,))
        existing_pass = cursor.fetchone()

        if existing_pass:
            cursor.execute(
                "UPDATE visitor_passes SET pass_code = %s, status = 'ACTIVE' WHERE log_id = %s",
                (pass_code, log_id),
            )
        else:
            cursor.execute(
                "INSERT INTO visitor_passes (log_id, pass_code, status) VALUES (%s, %s, 'ACTIVE')",
                (log_id, pass_code),
            )
        conn.commit()

        pass_data["pass_code"] = pass_code
        pass_data["pass_status"] = "ACTIVE"
        return jsonify(pass_data), 200
    except Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/pass/verify/<pass_code>", methods=["GET"])
def verify_pass(pass_code):
    """Security checkpoint verification of a Visitor Pass Code."""
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT vp.pass_id, vp.pass_code, vp.status AS pass_status,
                   DATE_FORMAT(vp.issued_at, '%r') AS issued_at,
                   (DATE(vp.issued_at) = CURDATE()) AS is_today,
                   vl.log_id, vl.status AS visit_status, vl.purpose,
                   v.full_name AS visitor_name, v.barcode_id,
                   h.full_name AS host_name, h.department
            FROM visitor_passes vp
            JOIN visit_logs vl ON vp.log_id = vl.log_id
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            WHERE vp.pass_code = %s
        """
        cursor.execute(query, (pass_code.strip(),))
        record = cursor.fetchone()

        if not record:
            return jsonify({"valid": False, "error": "Invalid Pass Code. Not found."}), 404

        if not record["is_today"] and record["pass_status"] == "ACTIVE":
            return jsonify({
                "valid": False,
                "error": "Pass expired (valid only on date of issue).",
                "details": record,
            }), 200

        is_valid = (
            record["pass_status"] == "ACTIVE"
            and record["visit_status"] == "CHECKED_IN"
            and bool(record["is_today"])
        )
        return jsonify({"valid": is_valid, "details": record}), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


# ==========================================
# 7. LOGS, EMERGENCY LIST & CSV REPORT EXPORT
# ==========================================
@app.route("/api/logs", methods=["GET"])
def get_daily_logs():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT vl.log_id, vl.barcode_id, v.full_name AS visitor_name, v.phone AS visitor_phone,
                   v.email AS visitor_email, h.full_name AS host_name, h.department, vl.purpose,
                   DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time,
                   IFNULL(DATE_FORMAT(vl.check_out_time, '%r'), '--') AS check_out_time,
                   vl.status
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            ORDER BY vl.check_in_time DESC
        """
        cursor.execute(query)
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/emergency-list", methods=["GET"])
def get_emergency_list():
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        query = """
            SELECT vl.barcode_id, v.full_name AS visitor_name, v.phone AS visitor_phone,
                   v.email AS visitor_email, h.full_name AS host_name,
                   DATE_FORMAT(vl.check_in_time, '%r') AS check_in_time
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
            WHERE vl.status = 'CHECKED_IN'
        """
        cursor.execute(query)
        return jsonify(cursor.fetchall()), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route("/api/reports/export", methods=["GET"])
def export_visit_report():
    """Exports visit logs as CSV, optionally filtered by ?date=YYYY-MM-DD."""
    filter_date = request.args.get("date", "").strip()
    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "Database connection failed"}), 500

    cursor = conn.cursor(dictionary=True)
    try:
        base_query = """
            SELECT vl.log_id, vl.barcode_id, v.full_name AS visitor_name,
                   IFNULL(v.phone, '') AS visitor_phone, IFNULL(v.email, '') AS visitor_email,
                   h.full_name AS host_name, h.department, vl.purpose,
                   DATE_FORMAT(vl.check_in_time, '%Y-%m-%d %r') AS check_in_time,
                   IFNULL(DATE_FORMAT(vl.check_out_time, '%Y-%m-%d %r'), '--') AS check_out_time,
                   vl.status
            FROM visit_logs vl
            JOIN visitors v ON vl.barcode_id = v.barcode_id
            JOIN hosts h ON vl.host_id = h.host_id
        """
        if filter_date:
            base_query += " WHERE DATE(vl.check_in_time) = %s ORDER BY vl.check_in_time DESC"
            cursor.execute(base_query, (filter_date,))
        else:
            base_query += " ORDER BY vl.check_in_time DESC"
            cursor.execute(base_query)

        rows = cursor.fetchall()
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "Log ID", "Barcode ID", "Visitor Name", "Phone", "Email",
            "Host", "Department", "Purpose", "Check-In", "Check-Out", "Status"
        ])
        for r in rows:
            writer.writerow([
                r["log_id"], r["barcode_id"], r["visitor_name"], r["visitor_phone"],
                r["visitor_email"], r["host_name"], r["department"], r["purpose"],
                r["check_in_time"], r["check_out_time"], r["status"]
            ])

        filename = f"vms_report_{filter_date or datetime.now().strftime('%Y%m%d')}.csv"
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


if __name__ == "__main__":
    is_debug = os.environ.get("FLASK_DEBUG", "true").lower() == "true"
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=is_debug)
