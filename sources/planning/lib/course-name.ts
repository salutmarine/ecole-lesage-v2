export function formatCourseName(name: string) {
    return name
        .toLocaleLowerCase('fr-FR')
        .replace(
            /(^|[^\p{L}\p{M}\p{N}’'])(\p{L})/gu,
            (_, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase('fr-FR'),
        )
}
