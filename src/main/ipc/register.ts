import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { hasOrigin } from '../security.ts';

export type Handle = <T>(channel: string, input: z.ZodType<T>, run: (input: T) => unknown) => void;

/** Every handler checks who is calling and validates the input before running. */
export function createHandle(trustedOrigin: string): Handle {
  return (channel, input, run) => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, payload: unknown) => {
      const frame = event.senderFrame;
      if (!frame || frame.parent !== null || !hasOrigin(frame.url, trustedOrigin)) {
        throw new Error('Origen no autorizado.');
      }
      const parsed = input.safeParse(payload);
      if (!parsed.success) throw new Error('Datos no válidos.');
      return run(parsed.data);
    });
  };
}
