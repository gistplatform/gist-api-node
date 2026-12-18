import net from "node:net";

export async function startClosingServer(onConnect = (socket) => socket.end()) {
  let acceptedCount = 0;
  const sockets = new Set();
  const server = net.createServer((socket) => {
    acceptedCount += 1;
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
    socket.resume();
    onConnect(socket);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("closing server did not bind to a TCP port");
  }
  return {
    port: address.port,
    acceptedCount: () => acceptedCount,
    async close() {
      for (const socket of sockets) {
        socket.destroy();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
