-- Add CHECK constraints for stealth_payouts data integrity

-- ephemeral_pubkey must be exactly 33 bytes (compressed public key)
ALTER TABLE "stealth_payouts"
ADD CONSTRAINT "chk_ephemeral_pubkey_length"
CHECK (octet_length("ephemeral_pubkey") = 33);

-- view_tag must be 0-255 (single byte)
ALTER TABLE "stealth_payouts"
ADD CONSTRAINT "chk_view_tag_range"
CHECK ("view_tag" >= 0 AND "view_tag" <= 255);

-- destination_pubkey must be exactly 32 bytes (x-coordinate)
ALTER TABLE "stealth_payouts"
ADD CONSTRAINT "chk_destination_pubkey_length"
CHECK (octet_length("destination_pubkey") = 32);
