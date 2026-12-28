import { expect, it } from 'vitest';
import { channelFrom } from './channel';

it.each([
  ['SomeChannel', 'somechannel'],
  [' #some_channel ', 'some_channel'],
  ['@somechannel', 'somechannel'],
  ['https://www.twitch.tv/SomeChannel/', 'somechannel'],
  ['twitch.tv/somechannel?sr=a', 'somechannel'],
  ['', null],
  ['two words', null],
])('reads the channel in %j', (typed, channel) => {
  expect(channelFrom(typed)).toBe(channel);
});
