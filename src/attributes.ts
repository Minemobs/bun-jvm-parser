import type { Between, ByteReader, ArrayWithLength, u1, u2, u4, ConstantPool, ConstantUtf8Info } from "../index";

export function parseAttributes(br: ByteReader, count: number, constantPool: ConstantPool): Attributes {
  const attributes: Attributes = [];
  for (let i = 0; i < count; i++) {
    attributes.push(readAttribute(br, constantPool));
  }
  return attributes;
}

function readVerificationType(br: ByteReader): VerificationTypeInfo {
  const tag = br.getUint8();
  if (tag !== 7 && tag !== 8) return { tag: tag as 0 };
  const data = br.getUint16();
  if (tag === 7) return { tag, cpoolIndex: data };
  return { tag, offset: data };
}

function readStackMapFrame(br: ByteReader): StackMapFrame {
  const frameType = br.getUint8();
  if (frameType >= 0 && frameType <= 63) return { frameType };
  if (frameType >= 64 && frameType <= 127) return { frameType, stack: [readVerificationType(br)] };
  if (frameType === 247) return { frameType, offsetDelta: br.getUint16(), stack: [readVerificationType(br)] };
  if (frameType >= 248 && frameType <= 250) return { frameType, offsetDelta: br.getUint16() };
  if (frameType === 251) return { frameType, offsetDelta: br.getUint16() };
  if (frameType >= 252 && frameType <= 254) {
    const offsetDelta = br.getUint16();
    const locals = [];
    const length = frameType - 251;
    for (let i = 0; i < length; i++) locals.push(readVerificationType(br));
    return { frameType, offsetDelta, locals };
  }
  if (frameType === 255) {
    const offsetDelta = br.getUint16();
    const numberOfLocals = br.getUint16();
    const locals: VerificationTypeInfo[] = [];
    for (let i = 0; i < numberOfLocals; i++) locals.push(readVerificationType(br));
    const numberOfStackItems = br.getUint16();
    const stack: VerificationTypeInfo[] = [];
    for (let i = 0; i < numberOfStackItems; i++) stack.push(readVerificationType(br));
    return { frameType, offsetDelta, numberOfLocals, locals, numberOfStackItems, stack };
  }
  throw Error("Unknown frame type");
}

function readExceptionTable(br: ByteReader, _: u2): ExceptionTable {
  return {
    startPC: br.getUint16(),
    endPC: br.getUint16(),
    handlerPC: br.getUint16(),
    catchType: br.getUint16()
  };
}

function readCodeAttribute(br: ByteReader, constantPool: ConstantPool, { attributeNameIndex, attributeLength }: AttributeInfo): CodeAttribute {
  const maxStack = br.getUint16();
  const maxLocals = br.getUint16();
  const codeLength = br.getUint32();
  const code = br.getUint8s(codeLength);
  const exceptionTableLength = br.getUint16();
  const exceptionTable: ExceptionTable[] = [];
  for (let i = 0; i < exceptionTableLength; i++) exceptionTable.push(readExceptionTable(br, exceptionTableLength));
  const attributesCount = br.getUint16();
  const attributes: Attributes = [];
  for (let i = 0; i < attributesCount; i++) attributes.push(readAttribute(br, constantPool));
  return {
    attributeNameIndex,
    attributeLength,
    maxStack,
    maxLocals,
    codeLength,
    code,
    exceptionTableLength,
    exceptionTable,
    attributesCount,
    attributes
  }
}

function readInnerClassAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): InnerClassesAttribute {
  const numberOfClasses = br.getUint16();
  const classes: Classes[] = [];
  for (let i = 0; i < numberOfClasses; i++) {
    classes.push({
      innerClassInfoIndex: br.getUint16(),
      outerClassInfoIndex: br.getUint16(),
      innerNameIndex: br.getUint16(),
      innerClassAccessFlags: br.getUint16(),
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    numberOfClasses,
    classes
  }
}

function readLineNumberTableAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): LineNumberTableAttribute {
  const lineNumberTableLength = br.getUint16();
  const lineNumberTable: LineNumberTableAttribute["lineNumberTable"] = [];
  for (let i = 0; i < lineNumberTableLength; i++) {
    lineNumberTable.push({
      startPC: br.getUint16(),
      lineNumber: br.getUint16()
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    lineNumberTableLength,
    lineNumberTable
  }
}

function readLocalVariableTableAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): LocalVariableTableAttribute {
  const localVariableTableLength = br.getUint16();
  const localVariableTable: LocalVariableTable[] = [];
  for (let i = 0; i < localVariableTableLength; i++) {
    localVariableTable.push({
      startPC: br.getUint16(),
      length: br.getUint16(),
      nameIndex: br.getUint16(),
      descriptorIndex: br.getUint16(),
      index: br.getUint16()
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    localVariableTableLength,
    localVariableTable
  }
}

function readLocalVariableTypeTableAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): LocalVariableTypeTableAttribute {
  const localVariableTypeTableLength = br.getUint16();
  const localVariableTypeTable: LocalVariableTypeTable[] = [];
  for (let i = 0; i < localVariableTypeTableLength; i++) {
    localVariableTypeTable.push({
      startPC: br.getUint16(),
      length: br.getUint16(),
      nameIndex: br.getUint16(),
      signatureIndex: br.getUint16(),
      index: br.getUint16()
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    localVariableTypeTableLength,
    localVariableTypeTable
  }
}

function readRuntimeVisibleAnnotationsAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): RuntimeVisibleAnnotationsAttribute {
  const numAnnotations = br.getUint16();
  return {
    attributeNameIndex,
    attributeLength,
    numAnnotations,
    annotations: readAnnotations(br, numAnnotations)
  }
}

function readAnnotations(br: ByteReader, numAnnotations: u2): Annotation[] {
  const annotations: Annotation[] = [];
  for (let i = 0; i < numAnnotations; i++) {
    annotations.push(readAnnotation(br));
  }
  return annotations;
}

function readElementValuePairs(br: ByteReader, length: u2): ElementValuePairs[] {
  const elementValuePairs: ElementValuePairs[] = [];
  for (let i = 0; i < length; i++) {
    const elementNameIndex = br.getUint16();
    const value = readElementValue(br);
    elementValuePairs.push({
      elementNameIndex,
      value
    });
  }
  return elementValuePairs;
}

function readAnnotation(br: ByteReader): Annotation {
  const typeIndex = br.getUint16();
  const numElementValuePairs = br.getUint16();
  const elementValuePairs = readElementValuePairs(br, numElementValuePairs);
  return {
    typeIndex,
    numElementValuePairs,
    elementValuePairs
  }
}

function readElementValue(br: ByteReader): ElementValue {
  const tag = br.getUint8();
  type UnionType = u2 | { typeNameIndex: u2, constNameIndex: u2 } | Annotation | { numValues: u2, values: ElementValue[] };
  const value: UnionType = readElementValueUnion(br, String.fromCharCode(tag) as ElementValueTags);
  return {
    tag,
    value
  }
}

function readElementValueUnion(br: ByteReader, tag: ElementValueTags) {
  switch (tag) {
    // Doing a fallthrough because all primitives types (String included) only use a u2
    case ElementValueTags.BYTE:
    case ElementValueTags.CHAR:
    case ElementValueTags.DOUBLE:
    case ElementValueTags.FLOAT:
    case ElementValueTags.INT:
    case ElementValueTags.LONG:
    case ElementValueTags.SHORT:
    case ElementValueTags.BOOLEAN:
    case ElementValueTags.STRING:
      return br.getUint16();
    case ElementValueTags.ENUM:
      return {
        typeNameIndex: br.getUint16(),
        constNameIndex: br.getUint16()
      }
    case ElementValueTags.CLASS:
      return br.getUint16()
    case ElementValueTags.ANNOTATION:
      return readAnnotation(br);
    case ElementValueTags.ARRAY:
      const numValues = br.getUint16();
      const elementValues: ElementValue[] = [];
      for (let i = 0; i < numValues; i++) {
        elementValues.push(readElementValue(br));
      }

      return {
        numValues,
        values: elementValues
      }
  }
}

function readRuntimeVisibleParameterAnnotationsAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): RuntimeVisibleParameterAnnotationsAttribute {
  const numParameters = br.getUint16();
  const parameterAnnotations: { numAnnotations: u2, annotations: Annotation[] }[] = [];
  for (let i = 0; i < numParameters; i++) {
    const numAnnotations = br.getUint16();
    parameterAnnotations.push({
      numAnnotations,
      annotations: readAnnotations(br, numAnnotations),
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    numParameters,
    parameterAnnotations
  }
}

function readTables(br: ByteReader, length: u2): Table[] {
  const tables: Table[] = [];
  for (let i = 0; i < length; i++) {
    tables.push({
      startPC: br.getUint16(),
      length: br.getUint16(),
      index: br.getUint16()
    });
  }
  return tables;
}

function readTypeAnnotation(br: ByteReader): TypeAnnotation {
  const targetType = br.getUint8();
  let targetInfo: TargetInfo = {};
  switch (targetType) {
    case 0x00:
    case 0x01:
      targetInfo = { typeParameterIndex: br.getUint8() } as TypeParameterTarget;
      break;
    case 0x10:
      targetInfo = { superTypeIndex: br.getUint16() } as SuperTypeTarget;
      break;
    case 0x11:
    case 0x12:
      targetInfo = { typeParameterIndex: br.getUint8(), boundIndex: br.getUint8() } as TypeParameterBoundTarget;
      break;
    case 0x13:
    case 0x14:
    case 0x15:
      targetInfo = {} as EmptyTarget;
      break;
    case 0x16:
      targetInfo = { formalParameterIndex: br.getUint8() } as FormalParameterTarget;
      break;
    case 0x17:
      targetInfo = { throwsTypeIndex: br.getUint16() } as ThrowsTarget;
      break;
    case 0x40:
    case 0x41:
      {
        const tableLength = br.getUint16();
        const table: Table[] = readTables(br, tableLength);
        targetInfo = { tableLength, table } as LocalvarTarget;
      }
      break;
    case 0x42:
      targetInfo = { exceptionTableIndex: br.getUint16() } as CatchTarget;
      break;
    case 0x43:
    case 0x44:
    case 0x45:
    case 0x46:
      targetInfo = { offset: br.getUint16() } as OffsetTarget;
      break;
    case 0x47:
    case 0x48:
    case 0x49:
    case 0x4A:
    case 0x4B:
      targetInfo = { offset: br.getUint16(), typeArgumentIndex: br.getUint8() } as TypeArgumentTarget;
      break;
    default: throw Error("Unknown targetType");
  }
  const pathLength = br.getUint8();
  const paths: Path[] = [];
  for (let i = 0; i < pathLength; i++) {
    paths.push({
      typePathKind: br.getUint8(),
      typeArgumentIndex: br.getUint8()
    });
  }
  const targetPath: TypePath = {
    pathLength,
    path: paths
  };
  const typeIndex = br.getUint16();
  const numElementValuePairs = br.getUint16();
  const elementValuePairs = readElementValuePairs(br, numElementValuePairs);
  return {
    targetType,
    targetInfo,
    targetPath,
    typeIndex,
    numElementValuePairs,
    elementValuePairs
  }
}

function readRuntimeVisibleTypeAnnotationsAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): RuntimeVisibleTypeAnnotationsAttribute {
  const numAnnotations = br.getUint16();
  const annotations: TypeAnnotation[] = [];
  for (let i = 0; i < numAnnotations; i++) {
    annotations.push(readTypeAnnotation(br));
  }
  return {
    attributeNameIndex,
    attributeLength,
    numAnnotations,
    annotations
  }
}

function readAnnotationDefaultAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): AnnotationDefaultAttribute {
  return {
    attributeNameIndex,
    attributeLength,
    defaultValue: readElementValue(br)
  };
}


function readBootstrapMethodsAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): BootstrapMethodsAttribute {
  const numBootstrapMethods = br.getUint16();
  const bootstrapMethods: BootstrapMethods[] = [];
  for (let i = 0; i < numBootstrapMethods; i++) {
    const bootstrapMethodRef = br.getUint16();
    const numBootstrapArguments = br.getUint16();
    const bootstrapArguments = br.getUint16s(numBootstrapArguments);
    bootstrapMethods.push({
      bootstrapMethodRef,
      numBootstrapArguments,
      bootstrapArguments
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    numBootstrapMethods,
    bootstrapMethods
  };
}

function readMethodParametersAttribute(br: ByteReader, { attributeNameIndex, attributeLength }: Attributes[number]): MethodParametersAttribute {
  const parametersCount = br.getUint8();
  const parameters: Parameters[] = [];
  for (let i = 0; i < parametersCount; i++) {
    const nameIndex = br.getUint16();
    const accessFlags = br.getUint16();
    parameters.push({
      nameIndex,
      accessFlags
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    parametersCount,
    parameters
  };
}

function readRecordAttribute(br: ByteReader, constantPool: ConstantPool, { attributeNameIndex, attributeLength }: Attributes[number]): RecordAttribute {
  const componentsCount = br.getUint16();
  const components: RecordComponentInfo[] = [];
  for (let i = 0; i < componentsCount; i++) {
    const nameIndex = br.getUint16();
    const descriptorIndex = br.getUint16();
    const attributesCount = br.getUint16();
    const attributes: Attributes = [];
    for (let j = 0; j < attributesCount; j++) {
      attributes.push(readAttribute(br, constantPool));
    }
    components.push({
      nameIndex,
      descriptorIndex,
      attributesCount,
      attributes
    });
  }
  return {
    attributeNameIndex,
    attributeLength,
    componentsCount,
    components
  }
}

function readModuleAttribute(br: ByteReader, constantPool: ConstantPool, { attributeNameIndex, attributeLength }: Attributes[number]): ModuleAttribute {
  const [moduleNameIndex, moduleFlags, moduleVersionIndex] = br.getUint16s(3);
  const requiresCount = br.getUint16();
  const requires: ModuleRequiresInfo[] = [];
  for(let i = 0; i < requiresCount; i++) {
    const [requiresIndex, requiresFlags, requiresVersionIndex] = br.getUint16s(3);
    requires.push({
      requiresIndex,
      requiresFlags,
      requiresVersionIndex
    });
  }

  const exportsCount = br.getUint16();
  const exports: ModuleExportsInfo[] = [];
  for(let i = 0; i < exportsCount; i++) {
    const [exportsIndex, exportsFlags, exportsToCount] = br.getUint16s(3);
    const exportsToIndex = br.getUint16s(exportsToCount);
    exports.push({
      exportsIndex,
      exportsFlags,
      exportsToCount,
      exportsToIndex
    });
  }

  const opensCount = br.getUint16();
  const opens: ModuleOpensInfo[] = [];
  for(let i = 0; i < opensCount; i++) {
    const [opensIndex, opensFlags, opensToCount] = br.getUint16s(3);
    const opensToIndex = br.getUint16s(opensToCount);
    opens.push({
      opensIndex,
      opensFlags,
      opensToCount,
      opensToIndex
    });
  }

  const usesCount = br.getUint16();
  const usesIndex = br.getUint16s(usesCount);

  const providesCount = br.getUint16();
  const provides: ModuleProvidesInfo[] = [];
  for(let i = 0; i < providesCount; i++) {
    const [providesIndex, providesWithCount] = br.getUint16s(3);
    const providesWithIndex = br.getUint16s(providesWithCount);
    provides.push({
      providesIndex,
      providesWithCount,
      providesWithIndex
    });
  }

  return {
    attributeNameIndex,
    attributeLength,
    moduleNameIndex,
    moduleFlags,
    moduleVersionIndex,
    requiresCount,
    requires,
    exportsCount,
    exports,
    opensCount,
    opens,
    usesCount,
    usesIndex,
    providesCount,
    provides
  }
}

export function readAttribute(br: ByteReader, constantPool: ConstantPool): Attributes[number] {
  const nameIndex = br.getUint16();
  const length = br.getUint32();
  const obj: Attributes[number] = { attributeNameIndex: nameIndex, attributeLength: length };
  const name = Buffer.from((constantPool[nameIndex - 1] as ConstantUtf8Info).bytes).toString("utf8");
  switch (name) {
    case "ConstantValue": {
      (obj as ConstantValueAttribute).constantValueIndex = br.getUint16();
      break;
    }
    case "Code": {
      return readCodeAttribute(br, constantPool, obj);
    }
    case "StackMapTable": {
      const smtAttribute = obj as StackMapTableAttribute;
      smtAttribute.numberOfEntries = br.getUint16();
      smtAttribute.entries = [];
      for (let i = 0; i < smtAttribute.numberOfEntries; i++) smtAttribute.entries.push(readStackMapFrame(br));
      break;
    }
    case "Exceptions": {
      const excAttribute = obj as ExceptionsAttribute;
      excAttribute.numberOfExceptions = br.getUint16();
      excAttribute.exceptionIndexTable = br.getUint16s(excAttribute.numberOfExceptions);
      break;
    }
    case "InnerClasses": {
      return readInnerClassAttribute(br, obj);
    }
    case "EnclosingMethod": {
      const encAttribute = obj as EnclosingMethodAttribute;
      encAttribute.classIndex = br.getUint16();
      encAttribute.methodIndex = br.getUint16();
      break;
    }
    case "Synthetic": {
      break;
    }
    case "Signature": {
      //TODO: read jvms8.pdf#%5B%7B%22num%22%3A906%2C%22gen%22%3A0%7D%2C%7B%22name%22%3A%22XYZ%22%7D%2C72%2C146%2Cnull%5D
      const sigAttribute = obj as SignatureAttribute;
      sigAttribute.signatureIndex = br.getUint16();
      break;
    }
    case "SourceFile": {
      const souAttribute = obj as SourceFileAttribute;
      souAttribute.sourceFileIndex = br.getUint16();
      break;
    }
    case "SourceDebugExtension": {
      const sdeAttribute = obj as SourceDebugExtensionAttribute;
      sdeAttribute.debugExtension = br.getUint8s(obj.attributeLength);
      break;
    }
    case "LineNumberTable": {
      return readLineNumberTableAttribute(br, obj);
    }
    case "LocalVariableTable": {
      return readLocalVariableTableAttribute(br, obj);
    }
    case "LocalVariableTypeTable": {
      return readLocalVariableTypeTableAttribute(br, obj);
    }
    case "Deprecated": {
      return obj;
    }
    case "RuntimeVisibleAnnotations":
    // The parsing code is the same, this is why we are using the same function
    case "RuntimeInvisibleAnnotations": {
      return readRuntimeVisibleAnnotationsAttribute(br, obj);
    }
    case "RuntimeVisibleParameterAnnotations": {
      return readRuntimeVisibleParameterAnnotationsAttribute(br, obj);
    }
    case "RuntimeInvisibleParameterAnnotations": {
      return readRuntimeVisibleParameterAnnotationsAttribute(br, obj);
    }
    case "RuntimeVisibleTypeAnnotations": {
      return readRuntimeVisibleTypeAnnotationsAttribute(br, obj);
    }
    case "RuntimeInvisibleTypeAnnotations": {
      return readRuntimeVisibleTypeAnnotationsAttribute(br, obj);
    }
    case "AnnotationDefault": {
      return readAnnotationDefaultAttribute(br, obj);
    }
    case "BootstrapMethods": {
      return readBootstrapMethodsAttribute(br, obj);
    }
    case "MethodParameters": {
      return readMethodParametersAttribute(br, obj);
    }
    case "Record": {
      return readRecordAttribute(br, constantPool, obj);
    }
    case "NestHost": {
      const nhAttr = obj as NestHostAttribute;
      nhAttr.hostClassIndex = br.getUint16();
      break;
    }
    case "NestMembers":
    case "PermittedSubclasses": {
      const nmAttr = obj as NestMembersAttribute | PermittedSubclassesAttribute;
      nmAttr.numberOfClasses = br.getUint16();
      nmAttr.classes = br.getUint16s(nmAttr.numberOfClasses);
      break;
    }
    case "Module":
      return readModuleAttribute(br, constantPool, obj);
    case "ModulePackages": {
      const mpAttr = obj as ModulePackagesAttribute;
      mpAttr.packageCount = br.getUint16();
      mpAttr.packageIndex = br.getUint16s(mpAttr.packageCount);
      break;
    }
    case "ModuleMainClass":
      return { attributeNameIndex: nameIndex, attributeLength: length, mainClassIndex: br.getUint16() } as ModuleMainClassAttribute;
    default:
      throw Error("Unknown AttributeNameIndex: " + name + " at index " + br.offset);
  }
  return obj;
}

export type AttributeInfo = {
  attributeNameIndex: u2;
  attributeLength: u4;
};

export type ConstantValueAttribute = AttributeInfo & {
  constantValueIndex: u2;
};

export type CodeAttribute = AttributeInfo & {
  maxStack: u2;
  maxLocals: u2;
  codeLength: u4;
  code: u1[];
  exceptionTableLength: u2;
  exceptionTable: ExceptionTable[];
  attributesCount: u2;
  attributes: Attributes;
};

export type StackMapTableAttribute = AttributeInfo & {
  numberOfEntries: u2;
  entries: StackMapFrame[];
};

type ExceptionsAttribute = AttributeInfo & {
  numberOfExceptions: u2;
  exceptionIndexTable: u2[];
};

type InnerClassesAttribute = AttributeInfo & {
  numberOfClasses: u2;
  classes: Classes[];
};

type EnclosingMethodAttribute = AttributeInfo & {
  classIndex: u2;
  methodIndex: u2;
};

type SyntheticAttribute = Omit<AttributeInfo, "attributeLength"> & {
  attributeLength: 0;
};

type SignatureAttribute = AttributeInfo & { signatureIndex: u2 };

type SourceFileAttribute = AttributeInfo & { sourceFileIndex: u2 };

type SourceDebugExtensionAttribute = AttributeInfo & {
  debugExtension: ArrayWithLength<u1, AttributeInfo["attributeLength"]>
};

type LineNumberTableAttribute = AttributeInfo & {
  lineNumberTableLength: u2;
  lineNumberTable: LineNumberTable[];
};

type LocalVariableTableAttribute = AttributeInfo & {
  localVariableTableLength: u2;
  localVariableTable: LocalVariableTable[];
};

type LocalVariableTypeTableAttribute = AttributeInfo & {
  localVariableTypeTableLength: u2;
  localVariableTypeTable: LocalVariableTypeTable[];
};

type DeprecatedAttribute = Omit<AttributeInfo, "attributeLength"> & {
  attributeLength: 0;
};

type RuntimeVisibleAnnotationsAttribute = AttributeInfo & {
  numAnnotations: u2;
  annotations: Annotation[];
};

type RuntimeInvisibleAnnotationsAttribute = AttributeInfo & {
  numAnnotations: u2;
  annotations: Annotation[];
};

type RuntimeVisibleParameterAnnotationsAttribute = AttributeInfo & {
  numParameters: u1;
  parameterAnnotations: ParameterAnnotations[];
};

type RuntimeInvisibleParameterAnnotationsAttribute = RuntimeVisibleParameterAnnotationsAttribute;

type RuntimeVisibleTypeAnnotationsAttribute = AttributeInfo & {
  numAnnotations: u2;
  annotations: TypeAnnotation[];
}

type RuntimeInvisibleTypeAnnotationsAttribute = RuntimeVisibleTypeAnnotationsAttribute;

type AnnotationDefaultAttribute = AttributeInfo & {
  defaultValue: ElementValue;
};

type BootstrapMethodsAttribute = AttributeInfo & {
  numBootstrapMethods: u2;
  bootstrapMethods: BootstrapMethods[];
};

type MethodParametersAttribute = AttributeInfo & {
  parametersCount: u1;
  parameters: Parameters[];
};

type NestHostAttribute = AttributeInfo & {
  hostClassIndex: u2;
}

type NestMembersAttribute = AttributeInfo & {
  numberOfClasses: u2;
  classes: u2[];
}

type PermittedSubclassesAttribute = NestMembersAttribute;

type RecordAttribute = AttributeInfo & {
  componentsCount: u2;
  components: RecordComponentInfo[];
};

type ModuleAttribute = AttributeInfo & {
  moduleNameIndex: u2;
  moduleFlags: u2;
  moduleVersionIndex: u2;

  requiresCount: u2;
  requires: ModuleRequiresInfo[];

  exportsCount: u2;
  exports: ModuleExportsInfo[];

  opensCount: u2;
  opens: ModuleOpensInfo[];

  usesCount: u2;
  usesIndex: u2[];

  providesCount: u2;
  provides: ModuleProvidesInfo[];
}

type ModulePackagesAttribute = AttributeInfo & {
  packageCount: u2;
  packageIndex: u2[];
}

type ModuleMainClassAttribute = AttributeInfo & {
  mainClassIndex: u2;
}

// Other

type ModuleProvidesInfo = {
  providesIndex: u2;
  providesWithCount: u2;
  providesWithIndex: u2[];
}

type ModuleOpensInfo = {
  opensIndex: u2;
  opensFlags: u2;
  opensToCount: u2;
  opensToIndex: u2[];
}

type ModuleRequiresInfo = {
  requiresIndex: u2;
  requiresFlags: u2;
  requiresVersionIndex: u2;
}

type ModuleExportsInfo = {
  exportsIndex: u2;
  exportsFlags: u2;
  exportsToCount: u2;
  exportsToIndex: u2[];
}

type RecordComponentInfo = {
  nameIndex: u2;
  descriptorIndex: u2;
  attributesCount: u2;
  attributes: AttributeInfo[];
}

export type Attributes = Array<
  AttributeInfo &
  (
    ConstantValueAttribute
    | CodeAttribute
    | StackMapTableAttribute
    | ExceptionsAttribute
    | InnerClassesAttribute
    | EnclosingMethodAttribute
    | SyntheticAttribute
    | SignatureAttribute
    | SourceFileAttribute
    | SourceDebugExtensionAttribute
    | LineNumberTableAttribute
    | LocalVariableTableAttribute
    | LocalVariableTypeTableAttribute
    | DeprecatedAttribute
    | RuntimeVisibleAnnotationsAttribute
    | RuntimeInvisibleAnnotationsAttribute
    | RuntimeVisibleParameterAnnotationsAttribute
    | RuntimeInvisibleParameterAnnotationsAttribute
    | RuntimeVisibleTypeAnnotationsAttribute
    | RuntimeInvisibleTypeAnnotationsAttribute
    | AnnotationDefaultAttribute
    | BootstrapMethodsAttribute
    | NestHostAttribute
    | NestMembersAttribute
    | PermittedSubclassesAttribute
    | RecordAttribute
    | MethodParametersAttribute
    | {}
  )
>;

// Other
type Parameters = {
  nameIndex: u2;
  accessFlags: u2;
};

type BootstrapMethods = {
  bootstrapMethodRef: u2;
  numBootstrapArguments: u2;
  bootstrapArguments: u2[];
};

type Path = {
  typePathKind: u1;
  typeArgumentIndex: u1;
};

type TypePath = {
  pathLength: u1;
  path: Path[];
};

type TargetInfo =
  TypeParameterTarget |
  SuperTypeTarget |
  TypeParameterBoundTarget |
  EmptyTarget |
  FormalParameterTarget |
  ThrowsTarget |
  LocalvarTarget |
  CatchTarget |
  OffsetTarget |
  TypeArgumentTarget;


type TypeParameterTarget = { typeParameterIndex: u1 };
type SuperTypeTarget = { superTypeIndex: u2 };
type TypeParameterBoundTarget = { typeParameterIndex: u1; boundIndex: u1 };
type EmptyTarget = Record<never, never>;
type FormalParameterTarget = { formalParameterIndex: u1 };
type ThrowsTarget = { throwsTypeIndex: u2 };
type LocalvarTarget = { tableLength: u2; table: Table[] };
type CatchTarget = { exceptionTableIndex: u2 };
type OffsetTarget = { offset: u2 };
type TypeArgumentTarget = { offset: u2; typeArgumentIndex: u1 };

type TypeAnnotation = {
  targetType: u1;
  targetInfo: TargetInfo;
  targetPath: TypePath;
  typeIndex: u2;
  numElementValuePairs: u2;
  elementValuePairs: ElementValuePairs[];
};

type ParameterAnnotations = {
  numAnnotations: u2;
  annotations: Annotation[];
};

type ElementValue = {
  tag: u1;
  value: u2 | { typeNameIndex: u2; constNameIndex: u2 } | u2 | Annotation | { numValues: u2; values: ElementValue[] };
};

type ElementValuePairs = {
  elementNameIndex: u2;
  value: ElementValue;
};

type Annotation = {
  typeIndex: u2;
  numElementValuePairs: u2;
  elementValuePairs: ElementValuePairs[];
};

type Table = { startPC: u2; length: u2; index: u2 };

type LocalVariableTypeTable = {
  startPC: u2;
  length: u2;
  nameIndex: u2;
  signatureIndex: u2;
  index: u2;
};

type LocalVariableTable = {
  startPC: u2;
  length: u2;
  nameIndex: u2;
  descriptorIndex: u2;
  index: u2;
};

type LineNumberTable = {
  startPC: u2;
  lineNumber: u2
};

type Classes = {
  innerClassInfoIndex: u2;
  outerClassInfoIndex: u2;
  innerNameIndex: u2;
  innerClassAccessFlags: u2;
};

type VerificationType<T extends u1> = { tag: T };
type TopVariableInfo = VerificationType<0>;
type IntergerVariableInfo = VerificationType<1>;
type FloatVariableInfo = VerificationType<2>;
type LongVariableInfo = VerificationType<4>;
type DoubleVariableInfo = VerificationType<3>;
type NullVariableInfo = VerificationType<5>;
type UninitializedThisVariableInfo = VerificationType<6>;
type ObjectVariableInfo = VerificationType<7> & { cpoolIndex: u2 };
type UninitializedVariableInfo = VerificationType<8> & { offset: u2 };

type VerificationTypeInfo =
  TopVariableInfo |
  IntergerVariableInfo |
  FloatVariableInfo |
  LongVariableInfo |
  DoubleVariableInfo |
  NullVariableInfo |
  UninitializedThisVariableInfo |
  ObjectVariableInfo |
  UninitializedVariableInfo;

type Frame<T> = { frameType: T };
type SameFrame = Frame<Between<u1, 0, 63>>;
type SameLocals1StackItemFrame = Frame<Between<u1, 64, 127>> & { stack: ArrayWithLength<VerificationTypeInfo, 1> };
type SameLocals1StackItemFrameExtended = Frame<247> & { offsetDelta: u2, stack: ArrayWithLength<VerificationTypeInfo, 1> };
type ChopFrame = Frame<Between<u1, 248, 250>> & { offsetDelta: u2 };
type SameFrameExtended = Frame<251> & { offsetDelta: u2 };
type AppendFrame = Frame<Between<u1, 252, 254>> & { offsetDelta: u2, locals: VerificationTypeInfo[] /* Length = this.frameType - 251 ~= [1; 3] */ }
type FullFrame = Frame<255> & { offsetDelta: u2, numberOfLocals: u2, locals: VerificationTypeInfo[], numberOfStackItems: u2, stack: VerificationTypeInfo[] };

type StackMapFrame =
  SameFrame |
  SameLocals1StackItemFrame |
  SameLocals1StackItemFrameExtended |
  ChopFrame |
  SameFrameExtended |
  AppendFrame |
  FullFrame;

type ExceptionTable = {
  startPC: u2;
  endPC: u2;
  handlerPC: u2;
  catchType: u2;
};

const enum ElementValueTags {
  // Primitives
  BYTE = "B",
  CHAR = "C",
  DOUBLE = "D",
  FLOAT = "F",
  INT = "I",
  LONG = "J",
  SHORT = "S",
  BOOLEAN = "Z",
  // Classes
  STRING = "s",
  ENUM = "e",
  CLASS = "c",
  ANNOTATION = "@",
  ARRAY = "["
}
