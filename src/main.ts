import { PretendChat } from './chat/pretend';
import { LocalTown, Show } from './engine';
import { createPlaceholderModels } from './engine/view/placeholder';
import { createStreamUi } from './ui';

const chat = new PretendChat();
const town = new LocalTown(chat);
console.log(town, Show, createPlaceholderModels, createStreamUi);
