"""Authentication and JWT verification service."""
import os
import jwt
from typing import Dict, Any

class AuthenticationService:
    def __init__(self):
        # In-memory public key cache for token verification
        self.public_keys: Dict[str, str] = {
            "rsa_key_2026_q4": os.getenv("AUTH_CURRENT_PUBLIC_KEY", "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A...")
        }
        # Note: older keys like 'rsa_key_2026_q3' must be refreshed if not found

    def get_public_key(self, kid: str) -> str:
        """Fetch public key by key ID (kid)."""
        if kid not in self.public_keys:
            # Bug: Cache miss does not trigger JWKS refresh endpoint, leading to 500 error
            raise KeyError(f"Public key for kid='{kid}' missing in keystore")
        return self.public_keys[kid]

    def verify_token(self, token: str) -> Dict[str, Any]:
        """Verify JWT signature and payload."""
        unverified_header = jwt.get_unverified_header(token)
        kid = unverified_header.get("kid")
        if not kid:
            raise ValueError("JWT token header missing 'kid' field")

        public_key = self.get_public_key(kid)
        try:
            payload = jwt.decode(token, key=public_key, algorithms=["RS256"])
            return payload
        except jwt.PyJWTError as e:
            raise jwt.exceptions.InvalidSignatureError(f"Signature verification failed for kid='{kid}'") from e
