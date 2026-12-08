declare const representationBrand: unique symbol;

/**
 * A value that went through a representer and is safe to send to a client.
 * Controllers only accept this type for response bodies and socket payloads,
 * so models can't be sent by accident.
 */
export type Representation<T> = T & { readonly [representationBrand]: true };

/** Marks a whitelisted, hand-built object as a representation. Use only inside representers. */
export function represent<T extends object>(value: T): Representation<T> {
  return value as Representation<T>;
}
