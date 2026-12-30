import { expect, test } from "bun:test";
import {
  ByteReader, getClassName, getInstructions, methodAccessFlagsToString,
  parseAttributes, parseConstantPool, parseInterfaces, parseMethods,
  type ConstantPool,
} from "../index";

function reader(...bytes: number[]) {
  return new ByteReader(new DataView(Uint8Array.from(bytes).buffer));
}

function names(...values: string[]): ConstantPool {
  return values.map(value => {
    const bytes = Array.from(new TextEncoder().encode(value));
    return { tag: 1 as const, length: bytes.length, bytes };
  });
}

test("reads big endian values and leaves the offset unchanged on a short read", () => {
  const br = reader(0xca, 0xfe, 0xba, 0xbe, 0, 61, 42);
  expect(br.getUint32()).toBe(0xcafebabe);
  expect(br.getUint16()).toBe(61);
  expect(() => br.getUint16()).toThrow(RangeError);
  expect(br.offset).toBe(6);
  expect(br.getUint8()).toBe(42);
});

test("long and double entries each reserve a second constant pool slot", () => {
  const br = reader(
    5, 0, 0, 0, 1, 0, 0, 0, 2, // #1 and #2
    6, 0x3f, 0xf0, 0, 0, 0, 0, 0, 0, // #3 and #4
    1, 0, 3, 65, 47, 66, // #5 Utf8 A/B
    7, 0, 5, // #6 Class
    0, 6, // interface index
  );
  const pool = parseConstantPool(br, 7);
  expect(pool.slice(0, 4)).toEqual([
    { tag: 5, highBytes: 1, lowBytes: 2 }, { tag: 0 },
    { tag: 6, highBytes: 0x3ff00000, lowBytes: 0 }, { tag: 0 },
  ]);
  expect(getClassName(6, pool)).toBe("A/B");
  expect(parseInterfaces(br, 1, pool)).toEqual([{ tag: 7, nameIndex: 5 }]);
  expect(br.offset).toBe(29);
});

test("an unknown constant pool tag reports its position", () => {
  const br = reader(1, 0, 1, 65, 255);
  expect(() => parseConstantPool(br, 3)).toThrow("Unexpected tag: 255 at byte offset: 4");
});

test("each record component has its own attribute count", () => {
  const pool = names("Record", "Signature", "items", "Ljava/util/List;", "count", "I",
    "Ljava/util/List<Ljava/lang/String;>;");
  const br = reader(
    0, 1, 0, 0, 0, 22, 0, 2, // Record, two components
    0, 3, 0, 4, 0, 1, // items has one Signature
    0, 2, 0, 0, 0, 2, 0, 7,
    0, 5, 0, 6, 0, 0, // count has no attributes
  );
  expect(parseAttributes(br, 1, pool)).toEqual([{
    attributeNameIndex: 1, attributeLength: 22, componentsCount: 2,
    components: [
      { nameIndex: 3, descriptorIndex: 4, attributesCount: 1,
        attributes: [{ attributeNameIndex: 2, attributeLength: 2, signatureIndex: 7 }] },
      { nameIndex: 5, descriptorIndex: 6, attributesCount: 0, attributes: [] },
    ],
  }]);
  expect(br.offset).toBe(28);
});

test("InnerClasses reads a two-byte class count", () => {
  const br = reader(0, 1, 0, 0, 0, 10, 0, 1, 0, 2, 0, 4, 0, 6, 0, 9);
  expect(parseAttributes(br, 1, names("InnerClasses"))).toEqual([{
    attributeNameIndex: 1, attributeLength: 10, numberOfClasses: 1,
    classes: [{ innerClassInfoIndex: 2, outerClassInfoIndex: 4, innerNameIndex: 6, innerClassAccessFlags: 9 }],
  }]);
  expect(br.offset).toBe(16);
});

test("PermittedSubclasses stops at the next attribute", () => {
  const br = reader(0, 1, 0, 0, 0, 6, 0, 2, 0, 5, 1, 4, 0, 2, 0, 0, 0, 0);
  expect(parseAttributes(br, 2, names("PermittedSubclasses", "Synthetic"))).toEqual([
    { attributeNameIndex: 1, attributeLength: 6, numberOfClasses: 2, classes: [5, 260] },
    { attributeNameIndex: 2, attributeLength: 0 },
  ]);
  expect(br.offset).toBe(18);
});

test("method code keeps instruction operands separate from opcodes", () => {
  const br = reader(
    0, 9, 0, 2, 0, 3, 0, 1, // public static answer()I, one attribute
    0, 1, 0, 0, 0, 15, 0, 1, 0, 0, // Code, max_stack, max_locals
    0, 0, 0, 3, 0x10, 42, 0xac, // bipush 42, ireturn
    0, 0, 0, 0, // no exceptions or nested attributes
  );
  const [method] = parseMethods(br, 1, names("Code", "answer", "()I"));
  const [attr] = method.attributes;
  if (!("code" in attr)) throw new Error("Expected Code attribute");
  expect(getInstructions(attr)).toEqual([{ name: "bipush", byte: 42 }, { name: "ireturn" }]);
  expect(br.offset).toBe(29);
});

test("abstract and strict use different method access bits", () => {
  expect(methodAccessFlagsToString(0x0401)).toEqual(["ACC_PUBLIC", "ACC_ABSTRACT"]);
  expect(methodAccessFlagsToString(0x0809)).toEqual(["ACC_PUBLIC", "ACC_STATIC", "ACC_STRICT"]);
});
