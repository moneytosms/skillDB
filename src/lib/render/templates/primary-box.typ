#import "/lib.typ": *
#set document(date: none, title: get(info, "name", default: "Resume"))
#show: setup

// Primary Box: two-column header, accent-filled section boxes, hollow bullets, skills as a list.
#let heading-box(title) = block(
  above: 1.1em, below: 0.6em, width: 100%, inset: (x: 6pt, y: 4pt), radius: 1.5pt, fill: accent,
  text(weight: "bold", size: 1.1em, tracking: 0.1em, fill: white, upper(title)),
)
#set list(marker: box(baseline: -0.2em, circle(radius: 0.17em, stroke: 0.5pt)))
#let entry(title, sub, right) = grid(
  columns: (1fr, auto), column-gutter: 1em,
  [*#title* #if sub != "" [#h(0.4em) #emph(sub)]], emph(right),
)
#let bullets(xs) = if xs.len() > 0 { list(..xs.map(b => [#b])) }

#let right-contacts = {
  let out = filled((get(info, "phone"),)).map(t => [#t])
  let email = get(info, "email")
  if email != "" { out.push(link("mailto:" + email, email)) }
  for (k, label) in (("linkedin", "LinkedIn"), ("github", "GitHub"), ("website", "Website")) {
    let u = get(info, k)
    if u != "" { out.push(link(u, label)) }
  }
  out
}
#grid(columns: (1fr, auto), column-gutter: 1em,
  [
    #text(size: 2.1em, weight: "bold", get(info, "name", default: "Your Name"))
    #if get(info, "location") != "" [#v(-0.4em) #get(info, "location")]
  ],
  align(right, {
    set par(leading: 0.4em)
    right-contacts.join(linebreak())
  }),
)

#let cover = get(data, "coverLetter")
#if cover != "" [#cover #pagebreak()]

#sections((
  experience: () => if items("experience").len() > 0 {
    heading-box("Experience")
    for e in items("experience") {
      block(breakable: false, below: 0.8em)[
        #entry(get(e, "role"), get(e, "company"), dates(e))
        #bullets(as-list(get(e, "description", default: ())))
      ]
    }
  },
  projects: () => if items("projects").len() > 0 {
    heading-box("Projects")
    for p in items("projects") {
      let tech = as-list(get(p, "technologies", default: ())).join(", ")
      block(breakable: false, below: 0.8em)[
        #grid(columns: (1fr, auto), column-gutter: 1em,
          [*#get(p, "name")* #if tech != none [#h(0.4em) #emph[(#tech)]]],
          if get(p, "link") != "" { link(get(p, "link"))[View] })
        #bullets(as-list(get(p, "description")))
      ]
    }
  },
  education: () => if items("education").len() > 0 {
    heading-box("Education")
    for e in items("education") {
      block(breakable: false, below: 0.8em)[
        #entry(get(e, "institution"), get(e, "degree"), dates(e))
        #let extra = filled((get(e, "cgpa"), get(e, "percentage"), get(e, "details")))
        #if extra.len() > 0 { text(fill: luma(90), extra.join(" | ")) }
      ]
    }
  },
  skills: () => if skills.len() > 0 {
    heading-box("Technical Skills")
    pad(left: 0.4em, grid(columns: (9em, 1fr), column-gutter: 0.6em, row-gutter: 0.55em,
      ..skills.map(((k, v)) => ([*#k:*], [#v])).flatten()))
  },
  awards: () => {
    let awards = as-list(get(data, "awards", default: ()))
    let certs = items("certifications")
    if awards.len() + certs.len() > 0 {
      heading-box("Awards & Certifications")
      list(
        ..awards.map(a => [#a]),
        ..certs.map(c => [*#get(c, "name")*#if get(c, "issuer") != "" [ — #get(c, "issuer")]#if get(c, "link") != "" [ #link(get(c, "link"))[Verify]]]),
      )
    }
  },
))
