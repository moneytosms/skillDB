// Two-column resume: main column (experience) on the left, sidebar (contact, skills) on the right.
#set page(paper: "us-letter", margin: 0.6in)
#set text(size: 10pt)

#grid(
  columns: (62%, 1fr),
  column-gutter: 0.3in,
  [
    #text(size: 20pt, weight: "bold")[Jordan Lee]

    #text(weight: "bold")[EXPERIENCE]

    #text(weight: "bold")[Platform Engineer], Globex #h(1fr) Jan 2020 - Present
    - Migrated 40 services to Kubernetes with zero downtime.
    - Cut cloud spend by 25% through rightsizing.

    #text(weight: "bold")[Systems Administrator], Initech #h(1fr) Jun 2016 - Dec 2019
    - Automated server provisioning with Ansible.
    - Ran on-call for a 200-host fleet.

    #text(weight: "bold")[EDUCATION]

    University of Texas, B.S. Computer Science #h(1fr) 2012 - 2016
  ],
  [
    #text(weight: "bold")[CONTACT]

    jordan.lee\@example.com

    +1 512 555 0147

    Austin, TX

    #text(weight: "bold")[SKILLS]

    Kubernetes

    Terraform

    Ansible

    Go

    Python
  ],
)
