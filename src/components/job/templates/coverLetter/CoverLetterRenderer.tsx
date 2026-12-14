/**
 * Cover Letter Template Renderer
 * Dynamically renders cover letter based on selected template
 */

import React from "react";

import { simpleI32HashString, toStableJsonString } from "@/lib";
import {
  CoverLetterTemplateType,
  resolveCoverLetterTemplate,
  SanitizedCustomization,
} from "@/types/customization";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import { BusinessProfessionalCoverLetter } from "./BusinessProfessionalCoverLetter";
import { CompactModernCoverLetter } from "./CompactModernCoverLetter";
import { CreativeModernCoverLetter } from "./CreativeModernCoverLetter";
import { TechSidebarCoverLetter } from "./TechSidebarCoverLetter";

export interface CoverLetterRendererProps {
  coverLetter: string;
  resume: ResumeJSON | null;
  customization: SanitizedCustomization;
  jobDetails?: JobDetailsJSON | null;
  editable?: boolean;
  onChange?: (html: string) => void;
}

const templateComponents: Record<
  CoverLetterTemplateType,
  React.ComponentType<CoverLetterRendererProps>
> = {
  "business-professional": BusinessProfessionalCoverLetter,
  "compact-modern": CompactModernCoverLetter,
  "tech-sidebar": TechSidebarCoverLetter,
  "creative-modern": CreativeModernCoverLetter,
};

export const CoverLetterRenderer: React.FC<CoverLetterRendererProps> = ({
  coverLetter,
  resume,
  customization,
  jobDetails,
  editable,
  onChange,
}) => {
  const TemplateComponent =
    templateComponents[resolveCoverLetterTemplate(customization)];

  const rerenderHash = simpleI32HashString(toStableJsonString(customization));

  return (
    <TemplateComponent
      key={rerenderHash}
      coverLetter={coverLetter}
      resume={resume}
      customization={customization}
      jobDetails={jobDetails}
      editable={editable}
      onChange={onChange}
    />
  );
};
