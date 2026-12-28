import { fulfil, type Order } from './orders';

/** Makes sounds away from the page, where it can take as long as it takes. */

const port = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(message: unknown, transfer: Transferable[]): void };
port.onmessage = ({ data }) => {
  const sound = fulfil(data, Math.random);
  port.postMessage(sound, [sound.buffer]);
};
