"""Regenerates the encrypted PDF fixtures used by documentExport.test.ts.

Requires pypdf with AES support:  pip install "pypdf[crypto]"
Run from this directory:          python3 make-fixtures.py
"""
from pypdf import PdfWriter


def write(name: str, user_password: str) -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=595, height=842)  # A4
    # Owner password set, permissions restricted (no modify/extract), like
    # typical certificates. An empty user password opens without prompting.
    writer.encrypt(
        user_password=user_password,
        owner_password="cartella-owner",
        algorithm="AES-128",
        permissions_flag=0b0100,  # print only
    )
    with open(name, "wb") as fh:
        writer.write(fh)


write("owner-password-only.pdf", "")
write("needs-open-password.pdf", "secret")
