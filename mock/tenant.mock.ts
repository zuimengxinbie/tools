import { defineMock } from "./base";

export default defineMock([
  {
    url: "tenants/options",
    method: ["GET"],
    body: {
      code: "00000",
      data: [
        {
          id: "1",
          name: "默认租户",
          code: "default",
          contactName: "管理员",
          contactPhone: "17621210366",
          contactEmail: "",
          domain: "default",
          logo: "",
          planId: "1",
          status: 1,
          remark: "",
          expireTime: null,
          isDefault: true,
        },
        {
          id: "2",
          name: "演示租户",
          code: "demo",
          contactName: "演示用户",
          contactPhone: "17621210366",
          contactEmail: "",
          domain: "demo",
          logo: "",
          planId: "2",
          status: 1,
          remark: "",
          expireTime: null,
          isDefault: false,
        },
      ],
      msg: "一切ok",
    },
  },
  {
    url: "tenants/current",
    method: ["GET"],
    body: {
      code: "00000",
      data: {
        id: "1",
        name: "默认租户",
        code: "default",
        contactName: "管理员",
        contactPhone: "17621210366",
        contactEmail: "",
        domain: "default",
        logo: "",
        planId: "1",
        status: 1,
        remark: "",
        expireTime: null,
        isDefault: true,
      },
      msg: "一切ok",
    },
  },
  {
    url: "tenants/:tenantId/switch",
    method: ["POST"],
    body({ params }) {
      const tenantId = Number(params.tenantId);

      const allTenants = [
        {
          id: "1",
          name: "默认租户",
          code: "default",
          contactName: "管理员",
          contactPhone: "17621210366",
          contactEmail: "",
          domain: "default",
          logo: "",
          planId: "1",
          status: 1,
          remark: "",
          expireTime: null,
          isDefault: true,
        },
        {
          id: "2",
          name: "演示租户",
          code: "demo",
          contactName: "演示用户",
          contactPhone: "17621210366",
          contactEmail: "",
          domain: "demo",
          logo: "",
          planId: "2",
          status: 1,
          remark: "",
          expireTime: null,
          isDefault: false,
        },
      ];

      const tenant = allTenants.find((t) => t.id === String(tenantId)) || null;

      return {
        code: tenant ? "00000" : "A0400",
        data: tenant,
        msg: tenant ? "切换租户成功" : "租户不存在",
      };
    },
  },
]);
