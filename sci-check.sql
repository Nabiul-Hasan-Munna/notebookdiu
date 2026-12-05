SELECT
    p.id AS post_id,
    p.title,
    p.author_id,
    f.fingerprint_type,
    f.fingerprint_hash,
    f.created_at
FROM posts p
LEFT JOIN sci_content_fingerprints f
    ON f.post_id = p.id
ORDER BY p.id DESC
LIMIT 15;
