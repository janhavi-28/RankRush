# Automated validation and flagged-product moderation

Normal submissions do not wait for admin approval. To publish, RankRush requires a reachable public HTTPS website, valid product fields and JPEG data, and a URL that is not already listed after normalization. URL normalization lowercases the hostname, removes `www.`, trailing path slashes, query parameters, and fragments. Existing legacy duplicates remain untouched; new duplicate submissions are blocked.

The metadata fetch resolves a hostname and rejects any private, loopback, link-local, or otherwise non-global address. It connects to the checked address with TLS hostname verification, revalidates every redirect, limits redirects, response bytes, and connection time. It fetches common Open Graph and HTML fields where available. Missing metadata can be entered manually; an unavailable website cannot be published.

A signed-in visitor other than the owner can report a published listing with a reason. Reports enter an admin queue without removing the listing automatically. An admin records a reason to dismiss reports or hide the product. A hidden product remains in the database and keeps its historical points, but it stops appearing publicly and cannot earn new visits. This does not certify ownership or eliminate coordinated abuse.
