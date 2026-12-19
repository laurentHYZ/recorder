import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');

function audioDir(): string {
  return path.join(DATA_DIR, 'audio');
}

/** Relative path kept in Postgres; the data dir is the only thing that needs backing up. */
export function audioPathFor(id: string): string {
  return path.join('audio', `${id}.webm`);
}

export async function saveAudio(id: string, bytes: Uint8Array): Promise<{ rel: string; size: number }> {
  await mkdir(audioDir(), { recursive: true });
  const rel = audioPathFor(id);
  await writeFile(path.join(DATA_DIR, rel), bytes);
  return { rel, size: bytes.byteLength };
}

export async function readAudio(rel: string): Promise<Uint8Array> {
  return readFile(path.join(DATA_DIR, rel));
}

export async function removeAudio(rel: string): Promise<void> {
  await unlink(path.join(DATA_DIR, rel)).catch(() => {});
}
