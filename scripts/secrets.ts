const SECRETS = [
  { name: 'token de Discord', pattern: /[\w-]{23,28}\.[\w-]{6}\.[\w-]{27,}/ },
  {
    name: 'webhook de Discord',
    pattern: /discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+/i,
  },
];

export interface SecretMatch {
  name: string;
  line: number;
}

/** Reports the kind and line of each secret, never its value. */
export function findSecrets(text: string): SecretMatch[] {
  return text.split('\n').flatMap((content, index) =>
    SECRETS.filter(({ pattern }) => pattern.test(content)).map(({ name }) => ({
      name,
      line: index + 1,
    })),
  );
}
