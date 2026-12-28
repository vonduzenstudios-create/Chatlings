/** Reads a channel name the way people type it: "Name", "#name", "@name" or the channel's web address. Null when there is none. */
export function channelFrom(answer: string): string | null {
  const name = answer.trim().replace(/^(https?:\/\/)?((www|m)\.)?twitch\.tv\//i, '').replace(/^[#@]/, '').replace(/[/?].*$/, '');
  return /^\w{1,25}$/.test(name) ? name.toLowerCase() : null;
}
