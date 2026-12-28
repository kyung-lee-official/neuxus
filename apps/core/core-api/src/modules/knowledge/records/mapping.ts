/** Mapping contract for the records (JSON/JSONL) embed pipeline. */

export const MAX_MAPPING_PATH_LENGTH = 200;
export const MAX_MAPPING_SECTION_COUNT = 100;

export type RecordsMappingSection = {
  heading: string;
  path: string;
};

export type RecordsMapping = {
  recordPath: string;
  idPath: string;
  titlePath: string;
  tagsPath: string;
  localePath: string;
  sections: RecordsMappingSection[];
};

export class RecordsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecordsValidationError";
  }
}

function readMappingString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new RecordsValidationError(`${label} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_MAPPING_PATH_LENGTH) {
    throw new RecordsValidationError(
      `${label} must be ${MAX_MAPPING_PATH_LENGTH} characters or fewer`,
    );
  }
  return trimmed;
}

/** Validate and normalize a mapping payload or stored JSON value. */
export function parseRecordsMapping(input: unknown): RecordsMapping {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new RecordsValidationError("mapping must be a JSON object");
  }
  const record = input as Record<string, unknown>;

  let sections: RecordsMappingSection[] = [];
  const rawSections = record.sections;
  if (rawSections !== undefined && rawSections !== null) {
    if (!Array.isArray(rawSections)) {
      throw new RecordsValidationError("mapping.sections must be an array");
    }
    if (rawSections.length > MAX_MAPPING_SECTION_COUNT) {
      throw new RecordsValidationError(
        `mapping.sections must contain at most ${MAX_MAPPING_SECTION_COUNT} items`,
      );
    }
    sections = rawSections.map((entry, index) => {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new RecordsValidationError(
          `mapping.sections[${index}] must be an object`,
        );
      }
      const section = entry as Record<string, unknown>;
      return {
        heading: readMappingString(
          section,
          "heading",
          `mapping.sections[${index}].heading`,
        ),
        path: readMappingString(
          section,
          "path",
          `mapping.sections[${index}].path`,
        ),
      };
    });
  }

  return {
    recordPath: readMappingString(record, "recordPath", "mapping.recordPath"),
    idPath: readMappingString(record, "idPath", "mapping.idPath"),
    titlePath: readMappingString(record, "titlePath", "mapping.titlePath"),
    tagsPath: readMappingString(record, "tagsPath", "mapping.tagsPath"),
    localePath: readMappingString(record, "localePath", "mapping.localePath"),
    sections,
  };
}
