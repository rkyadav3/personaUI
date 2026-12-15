import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { MemoryRouter } from "react-router-dom";
import PortfolioSite from "../../../project/src/components/portfolio/PortfolioSite.jsx";
import ScaledPreview from "../../../project/src/components/portfolio/ScaledPreview.jsx";
import { StudioSidebar } from "../../../project/src/components/Layout.jsx";
import Icon from "../../../project/src/components/portfolio/Icon.jsx";
import { normalizePage } from "../../../project/shared/pageSettings.js";
import { normalizePortfolio } from "../../../project/shared/portfolio.js";
import { Field } from "../../../project/src/components/Ui.jsx";
import "../../../project/src/styles.css";
import "../../../project/src/styles/portfolioEditor.css";
import "./direct-editing.css";

// Local, memory-only prototype. The real PortfolioSite and its theme are reused.
window.fetch = async () =>
  Response.json(
    { error: "This UI demo has no backend connection." },
    { status: 400 },
  );
const user = {
  id: "direct-ui-demo",
  name: "Demo user",
  slug: "demo-user",
  isAdmin: true,
};
const initial = {
  page: normalizePage({ glass: { on: false } }),
  portfolio: normalizePortfolio({
    bio: "A short introduction to your work.",
    about: { body: "Your profile introduction." },
  }),
};
const sectionNames = {
  intro: "Introduction",
  updates: "Updates",
  events: "Events",
  projects: "Projects",
  store: "Store",
  about: "About",
};
const editSelectors = [
  [".pf-h1 > span", "name", "Name shown"],
  [".pf-h1 > em", "headline", "Main heading"],
  [".pf-bio", "bio", "Short introduction"],
  [".pf-about", "photoAbout", "About section"],
  [".pf-sec-head h2", "aboutTitle", "About heading"],
  [".pf-about .pf-body", "aboutBody", "About text"],
  [".pf-photo:not(.about)", "photo", "Portrait"],
  [".pf-cta .pf-btn", "button", "Introduction button"],
];
const limits = {
  name: 60,
  headline: 70,
  bio: 320,
  aboutTitle: 60,
  aboutBody: 3000,
  button: 24,
};

function DirectEditingDemo() {
  const [model, setModel] = useState(initial),
    [history, setHistory] = useState([]),
    [future, setFuture] = useState([]);
  const [selected, setSelected] = useState(null),
    [mobile, setMobile] = useState(false),
    [mode, setMode] = useState("edit");
  const [notice, setNotice] = useState(""),
    [menu, setMenu] = useState(false);
  const urls = useRef(new Set());
  useEffect(
    () => () => urls.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );
  const change = (next) => {
    setHistory((x) => [...x.slice(-29), model]);
    setFuture([]);
    setModel(next);
    setNotice("Unsaved demo changes");
  };
  const customize = (patch) =>
    change({
      ...model,
      page: normalizePage({
        ...model.page,
        customization: { ...model.page.customization, ...patch },
      }),
    });
  const portfolio = (patch) =>
    change({
      ...model,
      portfolio: normalizePortfolio({ ...model.portfolio, ...patch }),
    });
  const textValue = (key) =>
    ({
      name: model.portfolio.heroName || "Demo",
      headline: model.portfolio.titleLine,
      bio: model.portfolio.bio,
      aboutTitle: model.portfolio.about.title || "About Demo",
      aboutBody: model.portfolio.about.body,
      button: model.portfolio.intro.label || "Chat with my AI",
    })[key];
  const editText = (key, value) => {
    const cleaned = value.slice(0, limits[key] || 320);
    if (["aboutTitle", "aboutBody"].includes(key))
      portfolio({
        about: {
          ...model.portfolio.about,
          [key === "aboutTitle" ? "title" : "body"]: cleaned,
        },
      });
    else if (key === "button")
      portfolio({ intro: { ...model.portfolio.intro, label: cleaned } });
    else
      portfolio({
        [{ name: "heroName", headline: "titleLine", bio: "bio" }[key]]: cleaned,
      });
  };
  const move = (from, to) => {
    if (from === to) return;
    const order = [...model.page.customization.homeOrder];
    order.splice(order.indexOf(from), 1);
    order.splice(order.indexOf(to), 0, from);
    customize({ homeOrder: order });
  };
  const nudge = (key, direction) => {
    const order = model.page.customization.homeOrder;
    const index = order.indexOf(key);
    const next = index + direction;
    if (next < 0 || next >= order.length) return;
    const copy = [...order];
    [copy[index], copy[next]] = [copy[next], copy[index]];
    customize({ homeOrder: copy });
  };
  const chooseImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice("Choose an image file.");
      return;
    }
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    change({
      ...model,
      page: normalizePage({
        ...model.page,
        hero: { ...model.page.hero, imageUrl: url },
      }),
    });
  };
  const data = {
    name: user.name,
    status: "published",
    purpose: "Your profile introduction.",
    education: [],
    contact: {},
    expertise: [],
    contributions: [],
    page: model.page,
    portfolio: model.portfolio,
    heroUrl: model.page.hero.imageUrl,
  };
  const isText = selected && limits[selected.key];
  return (
    <div className={`studio-shell direct-demo${menu ? " nav-open" : ""}`}>
      <StudioSidebar
        user={user}
        navOpen={menu}
        onToggleNav={() => setMenu(!menu)}
        onNavigate={() => {
          setMenu(false);
          setNotice("This demo stays on the page editor.");
        }}
        onLogout={() => setNotice("This is a local preview account.")}
      />
      <div className="studio-stage">
        <main className="studio-main portfolio-editor direct-editor">
          <div className="head">
            <div>
              <h1>Public page editor</h1>
              <p className="muted">
                Same page design · local demo · changes stay in this tab.
              </p>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={!history.length}
                onClick={() => {
                  setFuture((x) => [model, ...x]);
                  setModel(history.at(-1));
                  setHistory((x) => x.slice(0, -1));
                }}
              >
                Undo
              </button>
              <button
                type="button"
                className="btn"
                disabled={!future.length}
                onClick={() => {
                  setHistory((x) => [...x, model]);
                  setModel(future[0]);
                  setFuture((x) => x.slice(1));
                }}
              >
                Redo
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setMode(mode === "edit" ? "preview" : "edit");
                  setSelected(null);
                }}
              >
                {mode === "edit" ? "View preview" : "Back to editing"}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() =>
                  setNotice("Saved in this demo only. Nothing was published.")
                }
              >
                Save changes
              </button>
            </div>
          </div>
          <div className="direct-heading">
            <div className="pp-tabs" aria-label="Home sections">
              {["Introduction", "Numbers", "About"].map((label) => (
                <button
                  type="button"
                  key={label}
                  className={
                    selected?.section === "about"
                      ? label === "About"
                        ? "on"
                        : ""
                      : label === "Introduction"
                        ? "on"
                        : ""
                  }
                  onClick={() => {
                    setSelected({
                      key: label === "Numbers" ? "numbers" : "section",
                      section: label === "About" ? "about" : "intro",
                      label,
                    });
                    if (label === "Numbers")
                      setNotice(
                        "Select Numbers to add or edit the values under your portrait.",
                      );
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="row">
              <span className="pp-prev-label">Live preview · Home</span>
              <button
                type="button"
                className={`btn small ${!mobile ? "active" : ""}`}
                onClick={() => setMobile(false)}
              >
                Desktop
              </button>
              <button
                type="button"
                className={`btn small ${mobile ? "active" : ""}`}
                onClick={() => setMobile(true)}
              >
                Mobile
              </button>
            </div>
          </div>
          {mode === "edit" && (
            <div className="direct-help">
              <span>
                Double-click text to edit. Drag a section handle to reorder it.
              </span>
              <details>
                <summary>Hidden elements</summary>
                <div className="row">
                  {!model.page.customization.introButton && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => customize({ introButton: true })}
                    >
                      Show introduction button
                    </button>
                  )}
                  {model.page.customization.homeHidden.map((key) => (
                    <button
                      type="button"
                      className="btn"
                      key={key}
                      onClick={() =>
                        customize({
                          homeHidden:
                            model.page.customization.homeHidden.filter(
                              (x) => x !== key,
                            ),
                        })
                      }
                    >
                      Show {sectionNames[key]}
                    </button>
                  ))}
                  {model.page.customization.introButton &&
                    !model.page.customization.homeHidden.length && (
                      <span>Nothing is hidden.</span>
                    )}
                </div>
              </details>
            </div>
          )}
          <div className="direct-canvas">
            <ScaledPreview mobile={mobile}>
              <PortfolioSite
                data={data}
                slug={user.slug}
                user={user}
                sub="home"
                preview
              />
              {mode === "edit" && (
                <CanvasEditing
                  model={model}
                  selected={selected}
                  onSelect={setSelected}
                  onText={editText}
                  textValue={textValue}
                  onMove={move}
                  onNudge={nudge}
                  onHide={(key) =>
                    customize({
                      homeHidden: [...model.page.customization.homeHidden, key],
                    })
                  }
                />
              )}
            </ScaledPreview>
            {mode === "edit" && selected && (
              <aside
                className="card direct-inspector"
                aria-label="Selected element controls"
              >
                <div className="head">
                  <h3>{selected.label}</h3>
                  <button
                    type="button"
                    className="btn small"
                    aria-label="Close element controls"
                    onClick={() => setSelected(null)}
                  >
                    <Icon n="x" size={17} />
                  </button>
                </div>
                {isText && (
                  <>
                    <Field label={selected.label}>
                      <textarea
                        key={selected.key + selected.section}
                        defaultValue={textValue(selected.key)}
                        maxLength={limits[selected.key]}
                        rows={
                          selected.key.includes("Body") ||
                          selected.key === "bio"
                            ? 3
                            : 2
                        }
                        onBlur={(event) => {
                          if (event.target.value !== textValue(selected.key))
                            editText(selected.key, event.target.value);
                        }}
                      />
                    </Field>
                    <p className="hint">
                      Double-click in the preview for inline editing. Enter
                      saves; Escape cancels.
                    </p>
                  </>
                )}
                {selected.section === "intro" && (
                  <Field label="Heading alignment">
                    <select
                      value={model.page.customization.heroAlign}
                      onChange={(event) =>
                        customize({ heroAlign: event.target.value })
                      }
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                    </select>
                  </Field>
                )}
                {selected.key === "photo" && (
                  <>
                    <Field label="Portrait shape">
                      <select
                        value={model.page.customization.photoShape}
                        onChange={(event) =>
                          customize({ photoShape: event.target.value })
                        }
                      >
                        <option value="circle">Circle</option>
                        <option value="rounded">Rounded</option>
                        <option value="square">Square</option>
                      </select>
                    </Field>
                    <Field label="Replace photo">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={chooseImage}
                      />
                    </Field>
                    <Field label="Photo zoom">
                      <input
                        type="range"
                        min="1"
                        max="3"
                        step="0.05"
                        value={model.page.hero.zoom}
                        onChange={(event) =>
                          change({
                            ...model,
                            page: normalizePage({
                              ...model.page,
                              hero: {
                                ...model.page.hero,
                                zoom: Number(event.target.value),
                              },
                            }),
                          })
                        }
                      />
                    </Field>
                  </>
                )}
                {selected.key === "button" && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      customize({ introButton: false });
                      setSelected(null);
                    }}
                  >
                    Hide this button
                  </button>
                )}
                {selected.key === "numbers" && (
                  <>
                    <p className="hint">
                      Edit the numbers shown under your portrait.
                    </p>
                    {model.portfolio.stats.map((stat, index) => (
                      <div className="cols c2" key={index}>
                        <Field label="Value">
                          <input
                            value={stat.value}
                            onChange={(event) =>
                              portfolio({
                                stats: model.portfolio.stats.map((s, i) =>
                                  i === index
                                    ? { ...s, value: event.target.value }
                                    : s,
                                ),
                              })
                            }
                          />
                        </Field>
                        <Field label="Label">
                          <input
                            value={stat.label}
                            onChange={(event) =>
                              portfolio({
                                stats: model.portfolio.stats.map((s, i) =>
                                  i === index
                                    ? { ...s, label: event.target.value }
                                    : s,
                                ),
                              })
                            }
                          />
                        </Field>
                        <button
                          type="button"
                          className="btn small"
                          onClick={() =>
                            portfolio({
                              stats: model.portfolio.stats.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn"
                      disabled={model.portfolio.stats.length >= 4}
                      onClick={() =>
                        portfolio({
                          stats: [
                            ...model.portfolio.stats,
                            { value: "0", label: "Your label" },
                          ],
                        })
                      }
                    >
                      Add number
                    </button>
                  </>
                )}
                {selected.key === "section" && (
                  <>
                    <Field label="Introduction layout">
                      <select
                        value={model.page.customization.heroLayout}
                        onChange={(event) =>
                          customize({ heroLayout: event.target.value })
                        }
                      >
                        <option value="classic">Classic</option>
                        <option value="centered">Centered</option>
                        <option value="reversed">Reversed</option>
                      </select>
                    </Field>
                    <div className="row">
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => nudge(selected.section, -1)}
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => nudge(selected.section, 1)}
                      >
                        Move down
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        customize({
                          homeHidden: [
                            ...model.page.customization.homeHidden,
                            selected.section,
                          ],
                        });
                        setSelected(null);
                      }}
                    >
                      Hide section
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (selected.section === "intro")
                      change({
                        ...model,
                        page: normalizePage({
                          ...model.page,
                          hero: initial.page.hero,
                          customization: {
                            ...model.page.customization,
                            heroLayout: "classic",
                            heroAlign: "center",
                            photoShape: "circle",
                            introButton: true,
                          },
                        }),
                        portfolio: normalizePortfolio({
                          ...model.portfolio,
                          greeting: "",
                          heroName: "",
                          titleLine: "",
                          bio: initial.portfolio.bio,
                          intro: initial.portfolio.intro,
                        }),
                      });
                    else portfolio({ about: initial.portfolio.about });
                  }}
                >
                  Reset this section
                </button>
              </aside>
            )}
          </div>
          <p className="direct-status" role="status">
            {notice ||
              "Select a section or element to see only its relevant options."}
          </p>
        </main>
      </div>
    </div>
  );
}

function CanvasEditing({
  model,
  selected,
  onSelect,
  onText,
  textValue,
  onMove,
  onNudge,
  onHide,
}) {
  const ref = useRef(null),
    active = useRef(null),
    callbacks = useRef(null);
  callbacks.current = { onSelect, onText, textValue, onMove, onNudge, onHide };
  const [targets, setTargets] = useState([]);
  useLayoutEffect(() => {
    const doc = ref.current.ownerDocument,
      root = doc.querySelector(".pf");
    if (!root) return;
    root.classList.add("direct-preview");
    const wrappers = [...root.querySelectorAll(":scope > main > div")].filter(
      (x) => !x.classList.contains("pf-preview-edit"),
    );
    const order = model.page.customization.homeOrder.filter(
      (x) => !model.page.customization.homeHidden.includes(x),
    );
    const sections = wrappers
      .map((node, index) => ({ node, key: order[index] }))
      .filter((x) => x.key && x.node.childElementCount);
    sections.forEach(({ node, key }) => {
      node.dataset.demoSection = key;
      node.classList.add("direct-section");
    });
    setTargets(sections);
    for (const [selector, key, label] of editSelectors)
      for (const node of root.querySelectorAll(selector)) {
        node.dataset.demoKey = key;
        node.dataset.demoLabel = label;
        node.tabIndex = 0;
        node.classList.add("direct-selectable");
      }
    return () => {
      root.classList.remove("direct-preview");
      sections.forEach(({ node }) => {
        node.classList.remove("direct-section");
        delete node.dataset.demoSection;
      });
      for (const node of root.querySelectorAll("[data-demo-key]")) {
        delete node.dataset.demoKey;
        delete node.dataset.demoLabel;
        node.removeAttribute("tabindex");
        node.classList.remove("direct-selectable");
      }
    };
  }, [model]);
  useEffect(() => {
    const doc = ref.current.ownerDocument;
    const select = (event) => {
      if (event.target.closest(".direct-section-tools")) return;
      const node = event.target.closest("[data-demo-key]");
      if (!node) return;
      event.preventDefault();
      event.stopPropagation();
      callbacks.current.onSelect({
        key: node.dataset.demoKey,
        label: node.dataset.demoLabel,
        section:
          node.closest("[data-demo-section]")?.dataset.demoSection || "intro",
      });
    };
    const finish = (save) => {
      const editing = active.current;
      if (!editing) return;
      active.current = null;
      const value = editing.node.textContent;
      editing.node.removeAttribute("contenteditable");
      editing.node.classList.remove("direct-text-editing");
      if (save) callbacks.current.onText(editing.key, value);
      else editing.node.textContent = editing.before;
    };
    const start = (event) => {
      const node = event.target.closest("[data-demo-key]");
      if (!node || !limits[node.dataset.demoKey]) return;
      event.preventDefault();
      event.stopPropagation();
      finish(true);
      const key = node.dataset.demoKey;
      callbacks.current.onSelect({
        key,
        label: node.dataset.demoLabel,
        section:
          node.closest("[data-demo-section]")?.dataset.demoSection || "intro",
      });
      active.current = { node, key, before: node.textContent };
      node.textContent = callbacks.current.textValue(key);
      node.setAttribute("contenteditable", "plaintext-only");
      node.classList.add("direct-text-editing");
      node.focus();
      const range = doc.createRange();
      range.selectNodeContents(node);
      doc.getSelection().removeAllRanges();
      doc.getSelection().addRange(range);
    };
    const keys = (event) => {
      if (active.current) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        } else if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        }
        return;
      }
      if (event.key === "Enter" && event.target.matches("[data-demo-key]")) {
        select(event);
        if (limits[event.target.dataset.demoKey]) start(event);
      }
    };
    const blur = (event) => {
      if (active.current?.node === event.target) finish(true);
    };
    const dragover = (event) => {
      const target = event.target.closest("[data-demo-section]");
      if (
        target &&
        event.dataTransfer.types.includes("text/x-persona-section")
      ) {
        event.preventDefault();
        target.classList.add("direct-drop-target");
      }
    };
    const dragleave = (event) =>
      event.target
        .closest("[data-demo-section]")
        ?.classList.remove("direct-drop-target");
    const drop = (event) => {
      const target = event.target.closest("[data-demo-section]");
      const from = event.dataTransfer.getData("text/x-persona-section");
      if (!target || !from) return;
      event.preventDefault();
      doc
        .querySelectorAll(".direct-drop-target")
        .forEach((x) => x.classList.remove("direct-drop-target"));
      callbacks.current.onMove(from, target.dataset.demoSection);
    };
    doc.addEventListener("click", select, true);
    doc.addEventListener("dblclick", start, true);
    doc.addEventListener("keydown", keys, true);
    doc.addEventListener("blur", blur, true);
    doc.addEventListener("dragover", dragover);
    doc.addEventListener("dragleave", dragleave);
    doc.addEventListener("drop", drop);
    return () => {
      finish(false);
      doc.removeEventListener("click", select, true);
      doc.removeEventListener("dblclick", start, true);
      doc.removeEventListener("keydown", keys, true);
      doc.removeEventListener("blur", blur, true);
      doc.removeEventListener("dragover", dragover);
      doc.removeEventListener("dragleave", dragleave);
      doc.removeEventListener("drop", drop);
    };
  }, []);
  useEffect(() => {
    const doc = ref.current.ownerDocument;
    doc
      .querySelectorAll(".direct-selected")
      .forEach((x) => x.classList.remove("direct-selected"));
    if (selected)
      doc
        .querySelector(`[data-demo-key="${selected.key}"]`)
        ?.classList.add("direct-selected");
  }, [selected, model]);
  return (
    <>
      <span ref={ref} hidden />
      {targets.map(({ node, key }) =>
        createPortal(
          <div className="direct-section-tools">
            <button
              type="button"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData("text/x-persona-section", key);
                event.dataTransfer.effectAllowed = "move";
              }}
              aria-label={`Drag ${sectionNames[key]} section`}
              onClick={() =>
                onSelect({
                  key: "section",
                  section: key,
                  label: sectionNames[key],
                })
              }
            >
              <Icon n="menu" size={18} />
              {sectionNames[key]}
            </button>
            <button
              type="button"
              onClick={() =>
                onSelect({
                  key: "section",
                  section: key,
                  label: sectionNames[key],
                })
              }
            >
              Layout
            </button>
            <button type="button" onClick={() => onHide(key)}>
              Hide
            </button>
          </div>,
          node,
          key,
        ),
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={["/admin/settings"]}>
    <DirectEditingDemo />
  </MemoryRouter>,
);
