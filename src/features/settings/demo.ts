import { finish } from './backup'
import { convertV1 } from './backup-v1'

const project = (id: string, name: string, desc: string, folder: string, status: string, color: string, about: string) => ({ id, name, desc, folder, status, color, about })
const contest = (id: string, name: string, field: string, status: string, projectId?: string) =>
  ({ id, name, field, status, entries: projectId ? [{ id: `entry-${id}`, projectId, status }] : [] })

/** The prototype's sample data, in its own format so the importer does the conversion. */
export const demoWorkspace = () => finish(convertV1({ state: {
  folders: [
    { id: 'f1', name: 'Digital Business', color: 'amber' }, { id: 'f2', name: 'UI/UX Design', color: 'blue' },
    { id: 'f3', name: 'AI & Software', color: 'purple' }, { id: 'f4', name: 'Animation', color: 'green' },
  ],
  projects: [
    project('p1', 'Loyalin', 'Digital loyalty platform', 'f1', 'In development', '#4e956b', 'Digital loyalty cards for food and beverage SMEs.'),
    project('p2', 'Skomda Showcase', 'Student portfolio ecosystem', 'f2', 'In development', '#5c81c8', 'A workspace for verified student projects, achievements and portfolios.'),
    project('p3', 'Sangu', 'AI financial companion', 'f1', 'Planning', '#508d72', 'Personal finance assistant for Gen Z.'),
    project('p4', 'Creatorin', 'Creator collaboration platform', 'f1', 'Planning', '#926dd0', 'Collaboration between small businesses and creators.'),
    project('p5', 'Stiq', 'Screenshot & clipboard utility', 'f3', 'In development', '#55565c', 'A compact desktop productivity tool.'),
    project('p6', 'Beon Animation Workflow', 'AI-driven production automation', 'f4', 'Active', '#dc8758', 'Automated animation production workflow.'),
  ],
  contests: [
    contest('c1', 'VibeIT 2026', 'Web Development', 'Preparing', 'p1'),
    contest('c2', 'Traspac 2027', 'UI/UX Design', 'Preparing', 'p2'),
    contest('c3', 'DOAI 2027', 'AI Innovation', 'Planning'),
  ],
  tasks: [
    { id: 't1', name: 'Prepare video demo', competitionId: 'c1', entryId: 'entry-c1' },
    { id: 't2', name: 'Review proposal', competitionId: 'c2', entryId: 'entry-c2' },
    { id: 't3', name: 'Draft abstract', competitionId: 'c3' },
  ],
  achievements: [
    { id: 'a1', name: 'MOYI 2025', result: '1st place' }, { id: 'a2', name: 'JH Infra Competition 2025', result: '1st place' },
    { id: 'a3', name: 'FIKSI 2024', result: '3rd place' },
  ],
  prefs: { expanded: ['f1', 'p1', 'p1-competitions'] },
} }))
