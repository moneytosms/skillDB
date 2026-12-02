#import "/lib.typ": *
#set document(date: none, title: get(info, "name", default: "Resume"))
#show: setup

// Executive: left-aligned name, stacked italic contacts, highlighted titles.
#let mark(body) = box(fill: rgb("#fef9c3"), inset: (x: 2pt), outset: (y: 2pt), strong(body))
#let heading-rule(title) = block(
  above: 1.1em, below: 0.6em, width: 100%, inset: (bottom: 2pt), stroke: (bottom: 0.6pt + accent),
  text(weight: "bold", size: 1.15em, tracking: 0.03em, upper(title)),
)
#let entry(title, sub, right) = grid(
  columns: (1fr, auto), column-gutter: 1em,
  [#mark(title)#if sub != "" [ *|* #sub]],
  text(size: 0.9em, fill: luma(90), emph(right)),
)
#let bullets(xs) = if xs.len() > 0 { list(..xs.map(b => [#b])) }

#align(left)[
  #text(size: 2.1em, weight: "bold", get(info, "name", default: "Your Name"))
  #v(-0.5em)
  #set par(leading: 0.35em)
  #emph(contacts.join(linebreak()))
]

#let cover = get(data, "coverLetter")
#if cover != "" [#cover #pagebreak()]

#sections((
  experience: () => if items("experience").len() > 0 {
    heading-rule("Experience")
    for e in items("experience") {
      block(breakable: false, below: 0.8em)[
        #entry(get(e, "role"), get(e, "company"), dates(e))
        #bullets(as-list(get(e, "description", default: ())))
      ]
    }
  },
  projects: () => if items("projects").len() > 0 {
    heading-rule("Projects")
    for p in items("projects") {
      let tech = as-list(get(p, "technologies", default: ())).join(", ")
      block(breakable: false, below: 0.8em)[
        #grid(columns: (1fr, auto), column-gutter: 1em,
          [#mark(get(p, "name")) #if tech != none [#h(0.4em) #text(size: 0.9em, fill: luma(90), emph[(#tech)])]],
          if get(p, "link") != "" { link(get(p, "link"))[View] })
        #bullets(as-list(get(p, "description")))
      ]
    }
  },
  education: () => if items("education").len() > 0 {
    heading-rule("Education")
    for e in items("education") {
      block(breakable: false, below: 0.8em)[
        #entry(get(e, "institution"), get(e, "degree"), dates(e))
        #let extra = filled((get(e, "cgpa"), get(e, "percentage"), get(e, "details")))
        #if extra.len() > 0 { text(fill: luma(90), extra.join(" | ")) }
      ]
    }
  },
  skills: () => if skills.len() > 0 {
    heading-rule("Technical Skills")
    grid(columns: (auto, 1fr), column-gutter: 1em, row-gutter: 0.5em,
      ..skills.map(((k, v)) => ([*#k:*], [#v])).flatten())
  },
  awards: () => {
    let awards = as-list(get(data, "awards", default: ()))
    let certs = items("certifications")
    if awards.len() + certs.len() > 0 {
      heading-rule("Awards & Certifications")
      list(
        ..awards.map(a => [#a]),
        ..certs.map(c => [*#get(c, "name")*#if get(c, "issuer") != "" [ — #get(c, "issuer")]#if get(c, "link") != "" [ #link(get(c, "link"))[Verify]]]),
      )
    }
  },
))
