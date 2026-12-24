const MIB = 1024 * 1024;

/** https://docs.discord.com/developers/resources/message */
export const LIMITS = {
  content: 2000,
  embeds: 10,
  embedsTotal: 6000,
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  footer: 2048,
  author: 256,
  buttonRows: 5,
  buttonsPerRow: 5,
  buttonLabel: 80,
  buttonUrl: 512,
  files: 10,
  fileBytes: 20 * MIB,
  requestBytes: 25 * MIB,
  altText: 1024,
} as const;
