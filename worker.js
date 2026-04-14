importScripts('game.js', 'minimax.js');

self.onmessage = function (e) {
  const move = getAIMove(e.data);
  self.postMessage(move);
};
