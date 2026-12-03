export const adminSections = [
    {
        id: 'planning',
        label: 'Planning',
        description: 'Consultez le calendrier, filtrez les séances par cours ou par professeur et ajoutez des créneaux.',
        href: '/admin/planning',
        slug: 'planning',
    },
    {
        id: 'insights',
        label: 'Tableau de bord',
        description: 'Suivez le remplissage des séances, la demande par cours et la participation.',
        href: '/admin/tableau-de-bord',
        slug: 'tableau-de-bord',
    },
    {
        id: 'settings',
        label: 'Gestion des cours',
        description: 'Recherchez un cours, filtrez le catalogue par niveau et ajoutez ou modifiez les cours proposés.',
        href: '/admin/cours',
        slug: 'cours',
    },
    {
        id: 'students',
        label: 'Gestion des étudiants',
        description: 'Recherchez ou ajoutez un étudiant, puis ouvrez sa fiche pour retrouver ses cours et ses réservations.',
        href: '/admin/etudiants',
        slug: 'etudiants',
    },
    {
        id: 'teachers',
        label: 'Gestion des professeurs',
        description: 'Recherchez ou ajoutez un professeur, puis ouvrez sa fiche pour consulter ses séances et modifier ses coordonnées.',
        href: '/admin/professeurs',
        slug: 'professeurs',
    },
] as const
export type AdminSection = (typeof adminSections)[number]['id']
