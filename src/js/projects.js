import projectsData from "../data/projects.json";
import { attachProjectVisuals } from "./project-visuals.js";

const GRID_SELECTOR = "[data-projects-grid]";

const VIZ_MATCHERS = [
  { match: "back propagation", viz: "backprop", badge: "CUDA // NN" },
  { match: "ray tracing", viz: "raytracing", badge: "OPTICS // RT" },
  { match: "1brc", viz: "1brc", badge: "THREADS // 8W" },
  { match: "linear algebra", viz: "linalg", badge: "MATRIX // 2D" },
  { match: "internship", viz: "internships", badge: "POLL // 15M" },
];

const resolveProjectViz = (title = "") => {
  const normalized = title.toLowerCase();
  return VIZ_MATCHERS.find((entry) => normalized.includes(entry.match)) ?? null;
};

const createProjectCard = (project, index, spotlightCleanups) => {
  const card = document.createElement("article");
  card.className = "project-card surface-card";

  const onPointerMove = (event) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${(event.clientX - rect.left).toFixed(1)}px`);
    card.style.setProperty("--my", `${(event.clientY - rect.top).toFixed(1)}px`);
  };
  card.addEventListener("pointermove", onPointerMove, { passive: true });
  spotlightCleanups.push(() => {
    card.removeEventListener("pointermove", onPointerMove);
  });

  const vizMeta = resolveProjectViz(project.title);
  if (vizMeta) {
    const vizWrap = document.createElement("div");
    vizWrap.className = "project-viz-wrap";

    const canvas = document.createElement("canvas");
    canvas.className = "project-viz";
    canvas.dataset.vizType = vizMeta.viz;
    canvas.setAttribute("aria-hidden", "true");

    const badge = document.createElement("span");
    badge.className = "project-viz-badge";
    badge.textContent = vizMeta.badge;

    vizWrap.append(canvas, badge);
    card.append(vizWrap);
  }

  const body = document.createElement("div");
  body.className = "project-card-body";

  const head = document.createElement("div");
  head.className = "project-card-head";

  const title = document.createElement("h3");
  title.className = "project-title";
  title.textContent = project.title ?? "Untitled Project";

  const idxBadge = document.createElement("span");
  idxBadge.className = "project-index";
  idxBadge.textContent = String(index + 1).padStart(2, "0");

  head.append(title, idxBadge);

  const description = document.createElement("p");
  description.className = "project-description";
  description.textContent = project.description ?? "";

  body.append(head, description);

  if (Array.isArray(project.details) && project.details.length > 0) {
    const list = document.createElement("ul");
    list.className = "project-details";
    project.details.forEach((detail) => {
      if (!detail) return;
      const li = document.createElement("li");
      li.textContent = detail;
      list.append(li);
    });
    body.append(list);
  }

  if (project.url) {
    const footer = document.createElement("div");
    footer.className = "project-footer";

    const link = document.createElement("a");
    link.className = "project-cta";
    link.href = project.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `${project.linkText ?? "View Project"} ->`;

    footer.append(link);
    body.append(footer);
  }

  card.append(body);
  return card;
};

export const renderProjects = () => {
  const grid = document.querySelector(GRID_SELECTOR);
  if (!grid) {
    return { refreshColors: () => {}, destroy: () => {} };
  }

  const projects = Array.isArray(projectsData)
    ? projectsData
    : Array.isArray(projectsData?.projects)
      ? projectsData.projects
      : [];

  const spotlightCleanups = [];
  const fragment = document.createDocumentFragment();
  projects.forEach((project, index) => {
    fragment.append(createProjectCard(project, index, spotlightCleanups));
  });

  grid.replaceChildren(fragment);

  const visuals = attachProjectVisuals(grid);

  return {
    refreshColors: visuals.refreshColors,
    destroy: () => {
      spotlightCleanups.forEach((fn) => fn());
      visuals.destroy();
    },
  };
};
