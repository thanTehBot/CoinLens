"""Outgoing email over SMTP (any provider: Gmail app password, Resend,
SendGrid, Postmark, Amazon SES, ...)."""

import os
import smtplib
import ssl
from email.message import EmailMessage

from dotenv import load_dotenv

load_dotenv()

SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USERNAME = os.environ.get("SMTP_USERNAME", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM = os.environ.get("SMTP_FROM", "") or SMTP_USERNAME
SMTP_TIMEOUT = 15


class MailerError(RuntimeError):
    """Raised when an email cannot be sent."""


def is_configured() -> bool:
    return bool(SMTP_HOST and SMTP_FROM)


def send_email(to_address: str, subject: str, body: str) -> None:
    if not is_configured():
        raise MailerError("SMTP_HOST and SMTP_FROM must be set to send email.")

    message = EmailMessage()
    message["From"] = SMTP_FROM
    message["To"] = to_address
    message["Subject"] = subject
    message.set_content(body)

    context = ssl.create_default_context()
    try:
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT, context=context) as smtp:
                if SMTP_USERNAME:
                    smtp.login(SMTP_USERNAME, SMTP_PASSWORD)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT) as smtp:
                smtp.starttls(context=context)
                if SMTP_USERNAME:
                    smtp.login(SMTP_USERNAME, SMTP_PASSWORD)
                smtp.send_message(message)
    except (smtplib.SMTPException, OSError) as error:
        raise MailerError(f"SMTP send failed: {error}") from error
