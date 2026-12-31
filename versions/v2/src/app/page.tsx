import React from 'react';
import { Hero, About, Jobs, Featured, Projects, Contact } from '@/components';
import { getSortedPostsData } from '@/lib/api';
import { Job, Project } from '@/types';

export default async function Home() {
    // Cast the data to ensure it matches strict types
    const jobsData = (await getSortedPostsData('jobs')) as unknown as Job[];
    const shown = async (section: string) =>
        ((await getSortedPostsData(section)) as unknown as Project[]).filter((project) => project.showInProjects !== false);
    const featuredData = await shown('featured');
    const projectsData = await shown('projects');

    return (
        <main className="flex flex-col min-h-screen px-[25px] sm:px-[50px] md:px-[100px] lg:px-[150px] mx-auto w-full max-w-[1600px] overflow-x-clip counter-reset-section">
            <Hero />
            <About />
            {/* <Jobs data={jobsData} /> */}
            <Featured data={featuredData} />
            <Projects data={projectsData} />
            <Contact />
        </main>
    );
}
