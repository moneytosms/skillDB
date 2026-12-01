// Shared data contract for resume templates.
// /data.json = tailored resume JSON, /options.json = RenderOptions (src/lib/render/options.ts).
#let data = json("/data.json")
#let opt = json("/options.json")
#let accent = rgb(opt.accent)

#let fonts = (sans: ("Inter", "Liberation Sans"), serif: ("Libertinus Serif",), mono: ("DejaVu Sans Mono",))

#let get(d, k, default: "") = if type(d) == dictionary { d.at(k, default: default) } else { default }
#let info = get(data, "personalInfo", default: (:))
#let items(k) = { let v = get(data, k, default: ()); if type(v) == array { v } else { () } }
#let filled(xs) = xs.filter(x => x != none and x != "")
#let as-list(v) = if type(v) == array { filled(v) } else if v == none or v == "" { () } else { (v,) }
#let dates(e) = filled((get(e, "startDate"), get(e, "endDate"))).join(" – ")
#let skills = { let s = get(data, "skills", default: (:)); if type(s) == dictionary { s.pairs().filter(p => p.at(1) != "") } else { () } }

// Contact pieces as content: plain text, or links shown with a short label.
#let contacts = {
  let out = filled((get(info, "location"), get(info, "phone"))).map(t => [#t])
  let email = get(info, "email")
  if email != "" { out.push(link("mailto:" + email, email)) }
  for (k, label) in (("linkedin", "LinkedIn"), ("github", "GitHub"), ("website", "Website")) {
    let u = get(info, k)
    if u != "" { out.push(link(u, label)) }
  }
  out
}

#let setup(body) = {
  set page(paper: opt.paper, margin: opt.margin * 1in)
  set text(font: fonts.at(opt.font), size: opt.fontSize * 1pt, lang: "en")
  set par(leading: opt.leading * 1em, spacing: opt.leading * 1.6em)
  set list(indent: 0.4em, spacing: opt.leading * 1em)
  body
}

// Calls render[key]() for each visible section in the user's order.
#let sections(render) = for k in opt.sections { if k in render { (render.at(k))() } }
