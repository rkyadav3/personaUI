const fs = require('node:fs');
function edit(path, update) { fs.writeFileSync(path, update(fs.readFileSync(path, 'utf8'))); }
edit('src/prototype/AdminScreens.jsx', text => {
  text = text.replace('navigate(owner ? "/owner/support" : "/admin/inbox")', 'navigate(owner ? "/owner/support" : "/admin/inbox?tab=enquiries")');
  text = text.replace('const [tab, setTab] = useTab("all");', 'const [tab, setTab] = useTab("all");\nconst [category, setCategory] = useState("All categories");');
  text = text.replace('x.name.toLowerCase().includes(search.toLowerCase()),', 'x.name.toLowerCase().includes(search.toLowerCase()) && (category === "All categories" || x.category === category),');
  text = text.replace('setSearch("");\n                      setTab("all");', 'setSearch("");\nsetCategory(c);\nsetTab("all");');
  text = text.replace('<span className="muted">{rows.length} items · prices in INR</span>', '<span className="muted">{rows.length} items · prices in INR</span><select aria-label="Catalogue category" value={category} onChange={event => setCategory(event.target.value)}>{["All categories", ...categories].map(c => <option key={c}>{c}</option>)}</select>');
  text = text.replace('const { open, notify, enquiries } = useDemo();', 'const { open, notify, enquiries, visitorChats } = useDemo();');
  text = text.replace(/: \[\s*\[\s*"How do I begin user research\?",[\s\S]*?"What does your guide help readers learn\?",\s*\],\s*\]/, ': visitorChats.map(e => [e.name, e.sender, e.body])');
  text = text.replace('kind: "enquiry",\n                    item: enquiries.find', 'kind: tab === "chat" ? "chat" : "enquiry",\nitem: (tab === "chat" ? visitorChats : enquiries).find');
  text = text.replace(/const \{ notify, role \} = useDemo\(\);\s*const \[username, setUsername\] = useState\([\s\S]*?const \[changed, setChanged\] = useState\(false\);/, 'const { notify, role, accounts, setAccounts } = useDemo();\nconst { username, changed } = accounts[role];\nconst setUsername = value => setAccounts(x => ({ ...x, [role]: { ...x[role], username: value } }));');
  text = text.replace('setChanged(true);', 'setAccounts(x => ({ ...x, [role]: { ...x[role], changed: true } }));');
  text = text.replace('const [privateMode, setPrivateMode] = useState(false);\n  const [index, setIndex] = useState(true);', 'const { privacy, setPrivacy } = useDemo();\nconst { privateMode, index } = privacy;\nconst setPrivateMode = value => setPrivacy(x => ({ ...x, privateMode: value }));\nconst setIndex = value => setPrivacy(x => ({ ...x, index: value }));');
  const paymentsStart = text.indexOf('function Payments()'); const paymentsEnd = text.indexOf('function Conversations(', paymentsStart);
  const payments = text.slice(paymentsStart, paymentsEnd).replace('const { notify }', 'const { notify, payments, setPayments }').replace('defaultValue="ananya@example.test"', 'value={payments.email} onChange={event => setPayments(x => ({...x,email:event.target.value}))}').replace('placeholder="Add a phone number"', 'placeholder="Add a phone number" value={payments.phone} onChange={event => setPayments(x => ({...x,phone:event.target.value}))}');
  text = text.slice(0, paymentsStart) + payments + text.slice(paymentsEnd);
  text = text.replace('value={state.intro}\n                onChange={(event) => update("intro", event.target.value)}', 'value={area === "Home" || mainSite ? state.intro : state[`${area}Intro`] ?? ""}\nonChange={(event) => update(area === "Home" || mainSite ? "intro" : `${area}Intro`, event.target.value)}');
  return text.replace('state.footer ||', 'state.footer ??');
});
edit('src/prototype/Demo.jsx', text => {
  text = text.replace('aria-label="Open navigation"', 'aria-label="Open navigation" aria-expanded={menu} aria-controls="studio-navigation"');
  text = text.replace('<aside className=', '<aside id="studio-navigation" className=');
  text = text.replace('onClick={() => navigate("/public/home")}', 'onClick={() => { setPublicPerson("ananya@example.test"); navigate("/public/home"); }}');
  text = text.replace('if (/contact|center/i.test(question))', 'if (role !== "owner" && /contact|center/i.test(question))');
  text = text.replace('if (/create|add.*product/i.test(question))', 'if (role !== "owner" && /create|add.*product/i.test(question))');
  text = text.replace('setMessages((x) => [...x, { question, response }]);', 'if (role === "owner" && /support/i.test(question)) response = "Two sample support requests need review. Open Support to reply and update their status.";\nif (role === "owner" && /directory wording/i.test(question)) { response = "Here is a new directory heading to review."; change = { label: "Directory heading", before: "Current heading", after: "A home for independent minds.", apply: () => setSite(x => ({...x,heading:"A home for independent minds."})) }; }\nif (role === "owner" && /product|contact form/i.test(question)) { response = "This account manages the platform and main site. Product and personal-page changes belong to the relevant admin workspace."; change = null; }\nsetMessages((x) => [...x, { question, response }]);');
  text = text.replace('{[\n                "Explain my sales",\n                "Make the text larger",\n                "Center my contact form",\n                "Create a product",\n              ].map', '{(role === "owner" ? ["Explain platform sales", "Make directory text larger", "Review support", "Preview directory wording"] : ["Explain my sales", "Make the text larger", "Center my contact form", "Create a product"]).map');
  return text;
});
edit('src/prototype/PublicScreens.jsx', text => {
  text = text.replace('import { useDemo }', 'import { useDemo, usePublicWorkspace }');
  text = text.replace('const { page, navigate, profile, signedIn, setSignedIn, editor } = useDemo();', 'const { page, navigate, signedIn, setSignedIn, signedInRole, setSignedInRole, site } = useDemo();\nconst { profile, editor } = usePublicWorkspace();');
  text = text.replace('aria-label="Toggle profile navigation"', 'aria-label="Toggle profile navigation" aria-expanded={navOpen} aria-controls="public-navigation"');
  text = text.replace('aria-label="Public navigation"', 'aria-label="Public navigation" id="public-navigation"');
  text = text.replace('onClick={() => navigate("/admin/overview")}', 'onClick={() => navigate(`/${signedInRole}/overview`)}');
  text = text.replace('onSignIn={() => setSignedIn(true)}', 'onSignIn={account => { setSignedIn(true); setSignedInRole(account); }}');
  text = text.replace('{editor.footer || "Independent work. Meaningful conversations."}', '{(directory ? site.footer : editor.footer) ?? "Independent work. Meaningful conversations."}');
  text = text.replace('onSignIn();', 'onSignIn(register || account === "Admin" ? "admin" : "owner");');
  text = text.replace('const { people, tags, site, navigate, products } = useDemo();', 'const { people, tags, site, navigate, products, setPublicPerson } = useDemo();');
  text = text.replace('text-${site.textSize.toLowerCase()}', 'width-${(site.width || "Comfortable").toLowerCase()} text-${site.textSize.toLowerCase()}');
  text = text.replace('onClick={() => navigate("/public/home")}', 'onClick={() => { setPublicPerson(visible[0].email); navigate("/public/home"); }}');
  text = text.replace('{site.featuredLabel}', '{visible[0].email === "ananya@example.test" ? site.featuredLabel : `Meet ${visible[0].name.split(" ")[0]}`}');
  // The card callback is independent of the featured callback.
  text = text.replace('onClick={() => { setPublicPerson(visible[0].email); navigate("/public/home"); }}\n              >\n                <Avatar initials={p.initials}', 'onClick={() => { setPublicPerson(p.email); navigate("/public/home"); }}\n              >\n                <Avatar initials={p.initials}');
  text = text.replace('product={p} />', 'product={p} />');
  text = text.replace('const { profile, editor, products, activity, content, navigate } = useDemo();', 'const { navigate } = useDemo();\nconst { profile, editor, products, activity, content } = usePublicWorkspace();');
  text = text.replace('Books, practical resources, and time to work together.', '{editor.StoreIntro ?? "Books, practical resources, and time to work together."}');
  text = text.replace('A journal of what I’m making and learning.', '{editor.ActivityIntro ?? "A journal of what I’m making and learning."}');
  text = text.replace('function ProductTile({ product }) {\n  const { navigate } = useDemo();', 'function ProductTile({ product }) {\nconst { navigate } = useDemo();\nconst { profile } = usePublicWorkspace();');
  text = text.replace('<span className="cover-author">Ananya Rao</span>', '<span className="cover-author">{profile.name}</span>');
  text = text.replace('const { editor, notify } = useDemo();', 'const { notify } = useDemo();\nconst { editor, email } = usePublicWorkspace();');
  text = text.replace('<p>ananya@example.test</p>', '<p>{email}</p>');
  text = text.replace('const { profile, content, editor } = useDemo();', 'const { profile, content, editor } = usePublicWorkspace();');
  text = text.replace('Explore ideas from my published work.', '{editor.ChatIntro ?? "Explore ideas from my published work."}');
  text = text.replace('const { products, location, notify, navigate } = useDemo();', 'const { location, notify, navigate } = useDemo();\nconst { products, profile } = usePublicWorkspace();');
  text = text.replace('Ananya’s guide', '${profile.name}’s guide').replace('Ananya’s published work', '${profile.name}’s published work');
  // Interpolate persona responses using template strings.
  text = text.replace(/"([^"\n]*\$\{profile\.name\}[^"\n]*)"/g, '`$1`');
  return text;
});
