from mcp.server.fastmcp import FastMCP

server = FastMCP("fixture")


@server.tool()
def greet(name: str) -> str:
    return "Hello " + name


if __name__ == "__main__":
    server.run(transport="stdio")
