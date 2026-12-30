import raw from '../content/ruth.json';
import supportRaw from '../content/support.json';

export type ObjectId = 'sheet' | 'tags' | 'key' | 'photo' | 'machine';

export interface Line {
  speaker: string;
  text: string;
  /** How long the silent placeholder lasts. Replace with the recording's length. */
  seconds: number;
}

export interface RoomObject {
  id: ObjectId;
  name: string;
  line: Line;
  caption: string;
}

export type Content = Omit<typeof raw, 'objects'> & { objects: RoomObject[] };

export const content = raw as Content;
export const support = supportRaw;
