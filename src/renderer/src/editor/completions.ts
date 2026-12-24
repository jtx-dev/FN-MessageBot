import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { Directory } from '../server/directory.ts';
import { normalize, searchEmojis } from './emoji.ts';

const MEMBER_SEARCH_DELAY_MS = 250;
const USER_ID = /^\d{17,20}$/;

const option = (label: string, detail: string, apply: string): Completion => ({
  label,
  detail,
  apply: `${apply} `,
});

async function mentions(
  query: string,
  { catalog, searchMembers }: Directory,
  context: CompletionContext,
): Promise<Completion[] | null> {
  if (USER_ID.test(query)) return [option(`@${query}`, 'persona por ID', `<@${query}>`)];
  const wanted = normalize(query);
  const options = [
    ...['everyone', 'here']
      .filter((name) => name.startsWith(wanted))
      .map((name) => option(`@${name}`, 'avisa a todos', `@${name}`)),
    ...catalog.roles
      .filter(({ name }) => normalize(name).includes(wanted))
      .map(({ id, name }) => option(`@${name}`, 'rol', `<@&${id}>`)),
  ];
  if (!query) return options;

  // Typing fast must not trigger one request per letter.
  await new Promise((done) => setTimeout(done, MEMBER_SEARCH_DELAY_MS));
  if (context.aborted) return null;
  const members = await searchMembers(query);
  if (members) {
    options.push(...members.map(({ id, name }) => option(`@${name}`, 'persona', `<@${id}>`)));
  } else {
    options.push({
      label: 'No se pueden buscar personas',
      detail: 'escribe @ y pega su ID',
      apply: () => undefined,
    });
  }
  return options;
}

export function completeFrom(getDirectory: () => Directory) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    const found = context.matchBefore(/(?<![\w<:])[@#:][^\s@#:<>]*$/u);
    if (!found) return null;
    const trigger = found.text.charAt(0);
    const query = found.text.slice(1);
    const directory = getDirectory();
    let options: Completion[] | null;
    if (trigger === '@') options = await mentions(query, directory, context);
    else if (trigger === '#') {
      options = directory.catalog.channels
        .filter(({ name }) => normalize(name).includes(normalize(query)))
        .map(({ id, name, parentName }) => option(`#${name}`, parentName ?? '', `<#${id}>`));
    } else if (query.length < 2) return null;
    else {
      options = (await searchEmojis(query, directory.catalog.emojis, 30)).map(
        ({ value, label, imageUrl }) =>
          option(imageUrl ? `:${label}:` : `${value} ${label}`, imageUrl ? 'servidor' : '', value),
      );
    }
    if (!options?.length || context.aborted) return null;
    return { from: found.from, options, filter: false };
  };
}
