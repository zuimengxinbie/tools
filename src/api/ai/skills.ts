import { requestWorkbench } from "./workbench";

export interface SkillCatalog {
  root: string;
  items: {
    name: string;
    path: string;
    description: string;
    raw: string;
    body: string;
    updated: number;
  }[];
  skipped: string[];
}

export const loadSkills = () => requestWorkbench<SkillCatalog>("/skills");
