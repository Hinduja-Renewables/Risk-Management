from uvicorn.workers import UvicornWorker


class RiskUvicornWorker(UvicornWorker):
    """
    Uvicorn adds its own `server: uvicorn` response header, which arrives
    alongside the masked one SecurityHeadersMiddleware sets. nginx logs that as a
    duplicate header, drops one of them, and the real server name can win --
    undoing the masking. Suppress uvicorn's so the middleware's is the only one.

    `date` stays on: it is a required HTTP response header.
    """

    CONFIG_KWARGS = {**UvicornWorker.CONFIG_KWARGS, 'server_header': False}
