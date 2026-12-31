import React, { useRef } from 'react'
import abhijeetImg from './images/team/abhijeet.jpg'
import nishantImg from './images/team/nishant.jpg'
import vikasImg from './images/team/vikas.jpg'
import asmitImg from './images/team/asmitc.jpeg'

// Add future Core Team members straight to this array — they scroll smoothly to the right!
const TEAM = [
  {
    index: '01',
    name: 'Abhijeet K Salian',
    role: 'Founder · Lead Developer · AI/ML',
    bio: 'Leads Paperloop’s product vision, technical architecture, AI/ML integration, and development of the research-to-understanding experience.',
    tags: ['Product Architecture', 'AI / ML', 'Cloud Infrastructure'],
    image: abhijeetImg,
    alt: 'Portrait of Abhijeet K Salian, Founder and Lead Developer at Paperloop',
    objectPosition: '45% 22%',
  },
  {
    index: '02',
    name: 'Nishant Reddy',
    role: 'Co-founder · Frontend Engineer',
    bio: 'Shapes Paperloop’s frontend experience, interactive research visualisations, responsive layouts, and intuitive user interfaces.',
    tags: ['UI Engineering', 'Interactive Design', 'Frontend Development'],
    image: nishantImg,
    alt: 'Portrait of Nishant Reddy, Co-founder and Frontend Engineer at Paperloop',
    objectPosition: '45% 42%',
  },
  {
    index: '03',
    name: 'Vikas SM',
    role: 'Co-founder · Backend & Database Engineer',
    bio: 'Architects Paperloop’s backend infrastructure, database systems, authentication, API endpoints, and document-processing workflows.',
    tags: ['Backend APIs', 'Database Architecture', 'System Design'],
    image: vikasImg,
    alt: 'Portrait of Vikas SM, Co-founder and Backend & Database Engineer at Paperloop',
    objectPosition: '42% 44%',
  },
  {
    index: '04',
    name: 'Asmit Chatterjee',
    role: 'Co-founder · AI/ML · Backend',
    bio: 'Handles backend services, authentication, databases, and AI/ML pipelines for Paperloop—focused on keeping paper retrieval, summaries, and Q&A fast, grounded, and reliable.',
    tags: ['Backend & Auth', 'Databases', 'AI/ML Pipelines'],
    image: asmitImg,
    alt: 'Portrait of Asmit Chatterjee, Co-founder, AI/ML and Backend at Paperloop',
    objectPosition: '50% 38%',
  },
]

const IconChev = ({ dir }) => (
  <svg width="16" height="16" viewBox="0 0 256 256" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
    {dir === 'left' ? <polyline points="160 208 80 128 160 48" /> : <polyline points="96 48 176 128 96 208" />}
  </svg>
)

export default function TeamSection() {
  const railRef = useRef(null)
  const slideBy = (delta) => {
    railRef.current?.scrollBy({ left: delta * 340, behavior: 'smooth' })
  }

  return (
    <section id="team" className="lp-team-sec" aria-labelledby="team-heading">
      <div className="lp-team-header-bar">
        <div className="lp-team-intro" style={{ marginBottom: 0 }}>
          <div className="lp-team-meta-row">
            <span className="lp-team-index lp-mono">Founding Team</span>
          </div>
          <h2 id="team-heading" className="heading-4 lp-team-title">
            Built for students, by students.
          </h2>
          <p className="body-3 lp-team-sub">
            Meet the people building Paperloop — swipe or scroll horizontally as our core team
            grows.
          </p>
        </div>

        <div className="lp-team-arrows" aria-label="Scroll team">
          <button type="button" className="lp-team-arrow-btn" aria-label="Scroll left" onClick={() => slideBy(-1)}>
            <IconChev dir="left" />
          </button>
          <button type="button" className="lp-team-arrow-btn" aria-label="Scroll right" onClick={() => slideBy(1)}>
            <IconChev dir="right" />
          </button>
        </div>
      </div>

      <div className="lp-founders-rail" ref={railRef} role="region" aria-label="Team members">
        {TEAM.map((member) => (
          <article className="lp-founder-card" key={member.name}>
            <div className="lp-founder-portrait-wrap">
              <img
                src={member.image}
                alt={member.alt}
                loading="lazy"
                style={{ objectPosition: member.objectPosition }}
              />
              <span className="lp-founder-num lp-mono">{member.index}</span>
            </div>

            <div className="lp-founder-body">
              <div className="lp-founder-head">
                <h3 className="title-2 lp-founder-name">{member.name}</h3>
                <p className="caption-1 lp-founder-role">{member.role}</p>
              </div>
              <p className="body-6 lp-founder-bio">{member.bio}</p>
              <div className="lp-founder-tags" aria-label={`${member.name} expertise`}>
                {member.tags.map((tag) => (
                  <span key={tag} className="caption-4 lp-founder-tag">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
