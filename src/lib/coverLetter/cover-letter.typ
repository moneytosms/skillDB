// Standalone cover letter. /data.json = merged letter fields, /options.json = RenderOptions.
#let data = json("/data.json")
#let opt = json("/options.json")
#let accent = rgb(opt.accent)
#let fonts = (sans: ("Inter", "Liberation Sans"), serif: ("Libertinus Serif",), mono: ("DejaVu Sans Mono",))
#let sender = data.at("sender", default: (:))
#let field(d, k) = d.at(k, default: "")
#let filled(xs) = xs.filter(x => x != none and x != "")

#set document(date: none, title: "Cover letter")
#set page(paper: opt.paper, margin: opt.margin * 1in)
#set text(font: fonts.at(opt.font), size: opt.fontSize * 1pt, lang: "en", fill: black)
#set par(leading: opt.leading * 1em, spacing: opt.leading * 1.6em)

#let contact = filled((field(sender, "location"), field(sender, "phone"), field(sender, "email")))
#text(size: 1.8em, weight: "bold", field(sender, "name"))
#if contact.len() > 0 [#linebreak() #text(fill: luma(90), contact.join("  |  "))]

#v(0.6em)
#line(length: 100%, stroke: 0.8pt + accent)
#v(0.6em)

#field(data, "date")

#v(0.6em)
#text(weight: "bold", "Hiring team at " + field(data, "company"))
#linebreak()
#text(weight: "bold", "Re: " + field(data, "role"))

#v(0.6em)
#for p in data.at("paragraphs", default: ()) {
  block(breakable: true, below: 0.9em)[#p]
}

#block(above: 0.4em)[
  Sincerely,
  #linebreak()
  #field(sender, "name")
]
