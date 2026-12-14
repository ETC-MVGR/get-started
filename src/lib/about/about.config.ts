export interface LeadershipProfile {
  name: string;
  title: string;
  credentials?: string;
  email?: string;
  photo: string;
  bio: string;
  highlights?: string[];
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
        'Started by the 2022 batch super-seniors in coordination with Dr. P. Satheesh to open doors for students to gather, experiment, and build beyond the syllabus.',
    },
    blueprint: {
      chip: 'Phase 2: Blueprint',
      title: 'Turning curiosity into repeatable structure',
      subtitle:
        'Guided technical tracks, hands-on workshops, and mentor-reviewed workflows shaped under Dr. V. Jyothi, HOD of Data Engineering.',
    },
    execution: {
      chip: 'Phase 3: Execution',
      title: 'From shared foundation to six core builders',
      subtitle:
        'Leadership vision orbits forward in motion, slowing into sharp focus on the six core members carrying every session.',
    },
  },
  exHod: {
    name: 'Dr. P. Satheesh',
    title: 'Professor, Data Engineering — Club Founder & Faculty Mentor',
    credentials: 'M.Tech, Ph.D',
    email: 'satish@mvgrce.edu.in',
    photo: '/about/ex-hod.webp',
    bio: 'ETC Club was started by our 2022 batch super-seniors in close coordination with Dr. P. Satheesh, Professor in Data Engineering. Working in academia since 2002 with 20 years of institutional experience, he earned his Masters in Computer Science & Technology from Andhra University and his Doctoral Degree in Bioinformatics from Acharya Nagarjuna University. He guides research in Computational Intelligence (2 PhDs completed, 3 ongoing), provides consultancy to IBCB Vizag and Bioaxis Hyderabad, designs curricula for Software Engineering and UML, and serves as Convener of College ERP, Section Head & Disciplinary Member for CSE, and Chair for IEEE Computer Society (Vizag Bay Section). His contributions have been honored with the Young Researcher Award (JNTU Kakinada) and the Outstanding Scientist Award (Venus International Foundation).',
    highlights: [
      'Founded with 2022 Batch Super-Seniors',
      '20 Years Experience (Since 2002)',
      'Chair, IEEE Computer Society (Vizag Bay)',
      'Young Researcher & Outstanding Scientist Awardee',
      'MCSI, MIEEE, MIE, MIAENG, MIAEME, MIBCB',
    ],
  } satisfies LeadershipProfile,
  hod: {
    name: 'Dr. V. Jyothi',
    title: 'Associate Professor & HOD, Data Engineering',
    credentials: 'M.Tech, Ph.D',
    email: 'jyothi@mvgrce.edu.in',
    photo: '/about/hod.webp',
    bio: 'Dr. V. Jyothi serves as Associate Professor and Head of the Department of Data Engineering, while also handling the responsibility of Section Head for CSE (AIML). She completed her Masters in CSE and earned her Ph.D. from Andhra University for her research on Privacy in Social Networks. With 12 years of diverse experience across industry and academia since 2006, she is a Wipro Certified Trainer and a member of ISTE. She actively researches Data Publishing and Social Networks, guides research in Image Processing and Social Networks, and contributes to curriculum design for Web Technologies, Design Patterns, Distributed Databases, and Cloud Computing.',
    highlights: [
      'Section Head, CSE (AIML)',
      'Ph.D. in Privacy in Social Networks (Andhra University)',
      '12 Years Industry & Institutional Experience (Since 2006)',
      'Wipro Certified Trainer, Member of ISTE',
      'Web Tech, Design Patterns, Distributed DB, Cloud',
    ],
  } satisfies LeadershipProfile,
  members: [
    {
      id: 1,
      name: 'Member 1',
      role: 'President',
      photo: '/about/member-1.webp',
    },
    {
      id: 2,
      name: 'Member 2',
      role: 'Vice President',
      photo: '/about/member-2.webp',
    },
    {
      id: 3,
      name: 'Member 3',
      role: 'Core Member',
      photo: '/about/member-3.webp',
    },
    {
      id: 4,
      name: 'Member 4',
      role: 'Core Member',
      photo: '/about/member-4.webp',
    },
    {
      id: 5,
      name: 'Member 5',
      role: 'Core Member',
      photo: '/about/member-5.webp',
    },
    {
      id: 6,
      name: 'Member 6',
      role: 'Core Member',
      photo: '/about/member-6.webp',
    },
  ] satisfies CoreMemberProfile[],
};
