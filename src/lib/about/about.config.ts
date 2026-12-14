export interface LeadershipProfile {
  name: string;
  title: string;
  photo: string;
  bio: string;
}

export interface CoreMemberProfile {
  id: number;
  name: string;
  role: string;
  photo: string;
}

export const ABOUT_CONFIG = {
  colors: {
    ink: '#161513',
    muted: '#5c5850',
    cobalt: '#0b4cff',
    crimson: '#9e2f2c',
    paper: '#ffffff',
    stone: '#f5f4f0',
  },
  phases: {
    architecture: {
      chip: 'Phase 1: Architecture',
      title: 'The reason everyone is here: our community',
      subtitle:
        'A founding department vision that opened the doors for students to gather, experiment, and build beyond the syllabus.',
    },
    blueprint: {
      chip: 'Phase 2: Blueprint',
      title: 'Turning curiosity into repeatable structure',
      subtitle:
        'Guided technical tracks, hands-on workshops, and mentor-reviewed workflows drawn together as one living plan.',
    },
    execution: {
      chip: 'Phase 3: Execution',
      title: 'From shared foundation to six core builders',
      subtitle:
        'Leadership vision orbits forward in motion, slowing into sharp focus on the six core members carrying every session.',
    },
  },
  exHod: {
    name: 'Ex-HOD (Placeholder)',
    title: 'Founder & Former Head of Department',
    photo: '/about/placeholders/ex-hod.svg',
    bio: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio. Praesent libero. Sed cursus ante dapibus diam. Sed nisi. Nulla quis sem at nibh elementum imperdiet, laying the architectural foundation for peer-led student engineering at MVGR.',
  } satisfies LeadershipProfile,
  hod: {
    name: 'HOD (Placeholder)',
    title: 'Head of Department, Data Engineering',
    photo: '/about/placeholders/hod.svg',
    bio: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Duis sagittis ipsum. Praesent mauris. Fusce nec tellus sed augue semper porta. Mauris massa, guiding the club’s technical blueprint and mentoring student groups across every edition.',
  } satisfies LeadershipProfile,
  members: [
    {
      id: 1,
      name: 'Member 1',
      role: 'President',
      photo: '/about/placeholders/member-1.svg',
    },
    {
      id: 2,
      name: 'Member 2',
      role: 'Vice President',
      photo: '/about/placeholders/member-2.svg',
    },
    {
      id: 3,
      name: 'Member 3',
      role: 'Core Member',
      photo: '/about/placeholders/member-3.svg',
    },
    {
      id: 4,
      name: 'Member 4',
      role: 'Core Member',
      photo: '/about/placeholders/member-4.svg',
    },
    {
      id: 5,
      name: 'Member 5',
      role: 'Core Member',
      photo: '/about/placeholders/member-5.svg',
    },
    {
      id: 6,
      name: 'Member 6',
      role: 'Core Member',
      photo: '/about/placeholders/member-6.svg',
    },
  ] satisfies CoreMemberProfile[],
};
